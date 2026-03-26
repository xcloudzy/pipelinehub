const express = require('express');
const db = require('../config/database');
const { authenticate, requireSubscription } = require('../middleware/auth');
const TokenTracker = require('../utils/tokenTracker');
const { queuePipelineExecution, getJobStatus } = require('../services/queueService');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/pipelines/types
 * Get all available pipeline types
 */
router.get('/types', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name, display_name, description, config_schema FROM pipeline_types WHERE active = true'
    );
    res.json({ pipeline_types: result.rows });
  } catch (error) {
    console.error('Error fetching pipeline types:', error);
    res.status(500).json({ error: 'Failed to fetch pipeline types' });
  }
});

/**
 * GET /api/pipelines
 * Get user's pipelines
 */
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.*, pt.display_name as type_name, pt.description as type_description
       FROM pipelines p
       JOIN pipeline_types pt ON p.pipeline_type_id = pt.id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json({ pipelines: result.rows });
  } catch (error) {
    console.error('Error fetching pipelines:', error);
    res.status(500).json({ error: 'Failed to fetch pipelines' });
  }
});

/**
 * POST /api/pipelines
 * Create a new pipeline
 */
router.post('/', requireSubscription, async (req, res) => {
  try {
    const { pipeline_type_id, name, config } = req.body;

    if (!pipeline_type_id || !name) {
      return res.status(400).json({ error: 'pipeline_type_id and name are required' });
    }

    // Verify pipeline type exists
    const typeCheck = await db.query(
      'SELECT id FROM pipeline_types WHERE id = $1 AND active = true',
      [pipeline_type_id]
    );

    if (typeCheck.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid pipeline type' });
    }

    const result = await db.query(
      `INSERT INTO pipelines (user_id, pipeline_type_id, name, config)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.user.id, pipeline_type_id, name, JSON.stringify(config || {})]
    );

    res.status(201).json({
      message: 'Pipeline created successfully',
      pipeline: result.rows[0],
    });
  } catch (error) {
    console.error('Error creating pipeline:', error);
    res.status(500).json({ error: 'Failed to create pipeline' });
  }
});

/**
 * GET /api/pipelines/:id
 * Get pipeline details
 */
router.get('/:id', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.*, pt.display_name as type_name, pt.description as type_description
       FROM pipelines p
       JOIN pipeline_types pt ON p.pipeline_type_id = pt.id
       WHERE p.id = $1 AND p.user_id = $2`,
      [req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pipeline not found' });
    }

    res.json({ pipeline: result.rows[0] });
  } catch (error) {
    console.error('Error fetching pipeline:', error);
    res.status(500).json({ error: 'Failed to fetch pipeline' });
  }
});

/**
 * POST /api/pipelines/:id/run
 * Execute a pipeline
 */
router.post('/:id/run', requireSubscription, async (req, res) => {
  try {
    const { input_data } = req.body;

    // Get pipeline
    const pipelineResult = await db.query(
      `SELECT p.*, pt.name as type_name
       FROM pipelines p
       JOIN pipeline_types pt ON p.pipeline_type_id = pt.id
       WHERE p.id = $1 AND p.user_id = $2 AND p.active = true`,
      [req.params.id, req.user.id]
    );

    if (pipelineResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pipeline not found' });
    }

    const pipeline = pipelineResult.rows[0];

    // Check token quota (estimate: 50M tokens for YouTube script pipeline)
    const estimatedTokens = 50000000; // TODO: Make this dynamic per pipeline type
    const quota = await TokenTracker.checkQuota(req.user.id, estimatedTokens);

    if (!quota.allowed) {
      return res.status(403).json({
        error: 'Insufficient tokens',
        message: `You need ${estimatedTokens} tokens but only have ${quota.remaining} remaining`,
        quota,
      });
    }

    // Create pipeline run
    const runResult = await db.query(
      `INSERT INTO pipeline_runs (pipeline_id, user_id, status, input_data, started_at)
       VALUES ($1, $2, 'pending', $3, NOW())
       RETURNING *`,
      [pipeline.id, req.user.id, JSON.stringify(input_data || {})]
    );

    const run = runResult.rows[0];

    // Queue the pipeline execution
    try {
      await queuePipelineExecution({
        runId: run.id,
        userId: req.user.id,
        pipelineId: pipeline.id,
        pipelineType: pipeline.type_name,
        config: pipeline.config,
        inputData: input_data || {},
      });
      
      console.log(`✓ Pipeline run #${run.id} queued successfully`);
    } catch (queueError) {
      console.error('Failed to queue pipeline:', queueError);
      // Update run status to failed
      await db.query(
        `UPDATE pipeline_runs SET status = 'failed', error_message = $1 WHERE id = $2`,
        ['Failed to queue execution', run.id]
      );
      return res.status(500).json({ error: 'Failed to queue pipeline execution' });
    }

    res.status(202).json({
      message: 'Pipeline execution queued',
      run: {
        id: run.id,
        status: run.status,
        created_at: run.created_at,
      },
    });
  } catch (error) {
    console.error('Error running pipeline:', error);
    res.status(500).json({ error: 'Failed to start pipeline' });
  }
});

/**
 * GET /api/pipelines/:id/runs
 * Get pipeline execution history
 */
router.get('/:id/runs', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, status, tokens_consumed, started_at, completed_at, created_at
       FROM pipeline_runs
       WHERE pipeline_id = $1 AND user_id = $2
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.params.id, req.user.id]
    );

    res.json({ runs: result.rows });
  } catch (error) {
    console.error('Error fetching runs:', error);
    res.status(500).json({ error: 'Failed to fetch runs' });
  }
});

/**
 * GET /api/pipelines/runs/:runId
 * Get specific run details
 */
router.get('/runs/:runId', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM pipeline_runs
       WHERE id = $1 AND user_id = $2`,
      [req.params.runId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Run not found' });
    }

    res.json({ run: result.rows[0] });
  } catch (error) {
    console.error('Error fetching run:', error);
    res.status(500).json({ error: 'Failed to fetch run' });
  }
});

/**
 * DELETE /api/pipelines/:id
 * Soft-delete a pipeline
 */
router.delete('/:id', async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE pipelines SET active = false, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND active = true
       RETURNING id`,
      [req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pipeline not found' });
    }

    res.json({ message: 'Pipeline deleted successfully' });
  } catch (error) {
    console.error('Error deleting pipeline:', error);
    res.status(500).json({ error: 'Failed to delete pipeline' });
  }
});

module.exports = router;
