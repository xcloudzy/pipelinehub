const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { logAdminAction } = require('../../utils/auditLog');

// GET /api/admin/pipeline-runs
// Query params: status, pipeline_type, page, limit
router.get('/pipeline-runs', async (req, res) => {
  try {
    const { status, pipeline_type } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push('pr.status = $' + params.length);
    }

    if (pipeline_type) {
      params.push(pipeline_type);
      conditions.push('pt.name = $' + params.length);
    }

    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    // Count query (reuse same params)
    const countResult = await db.query(
      'SELECT COUNT(*) FROM pipeline_runs pr' +
      ' JOIN pipelines p ON p.id = pr.pipeline_id' +
      ' JOIN pipeline_types pt ON pt.id = p.pipeline_type_id' +
      ' JOIN users u ON u.id = pr.user_id' +
      ' ' + where,
      params
    );

    const total = parseInt(countResult.rows[0].count);

    // Add pagination params
    params.push(limit);
    const limitParam = '$' + params.length;
    params.push(offset);
    const offsetParam = '$' + params.length;

    const result = await db.query(
      'SELECT pr.id, pr.status, pr.tokens_consumed, pr.error_message,' +
      '       pr.started_at, pr.completed_at, pr.created_at,' +
      '       u.email AS user_email,' +
      '       p.name AS pipeline_name,' +
      '       pt.name AS pipeline_type,' +
      '       pt.display_name AS pipeline_type_display' +
      ' FROM pipeline_runs pr' +
      ' JOIN pipelines p ON p.id = pr.pipeline_id' +
      ' JOIN pipeline_types pt ON pt.id = p.pipeline_type_id' +
      ' JOIN users u ON u.id = pr.user_id' +
      ' ' + where +
      ' ORDER BY pr.created_at DESC' +
      ' LIMIT ' + limitParam + ' OFFSET ' + offsetParam,
      params
    );

    res.json({
      pipeline_runs: result.rows,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Admin get pipeline runs error:', error);
    res.status(500).json({ error: 'Failed to fetch pipeline runs' });
  }
});

// POST /api/admin/pipeline-runs/:id/cancel
router.post('/pipeline-runs/:id/cancel', async (req, res) => {
  try {
    const { id } = req.params;

    const runResult = await db.query(
      'SELECT id, status FROM pipeline_runs WHERE id = $1',
      [id]
    );

    if (runResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pipeline run not found' });
    }

    const run = runResult.rows[0];
    const cancellableStates = ['pending', 'running'];

    if (!cancellableStates.includes(run.status)) {
      return res.status(409).json({ error: 'Pipeline run is not in a cancellable state' });
    }

    await db.query(
      "UPDATE pipeline_runs SET status = 'cancelled', completed_at = NOW() WHERE id = $1",
      [id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'cancel_pipeline_run',
      targetEntity: 'pipeline_runs',
      targetEntityId: run.id,
      beforeState: { status: run.status },
      afterState: { status: 'cancelled' },
    });

    res.json({ message: 'Pipeline run cancelled successfully', id: run.id });
  } catch (error) {
    console.error('Admin cancel pipeline run error:', error);
    res.status(500).json({ error: 'Failed to cancel pipeline run' });
  }
});

module.exports = router;
