const db = require('../config/database');
const TokenTracker = require('../utils/tokenTracker');

/**
 * Base Pipeline class
 * All pipeline implementations should extend this
 */
class BasePipeline {
  constructor(runId, userId, config, inputData) {
    this.runId = runId;
    this.userId = userId;
    this.config = config;
    this.inputData = inputData;
  }

  /**
   * Update pipeline run status
   */
  async updateStatus(status, data = {}) {
    const updates = { status };
    
    if (status === 'running' && !data.started_at) {
      updates.started_at = new Date();
    }
    
    if (status === 'completed' || status === 'failed') {
      updates.completed_at = new Date();
    }

    if (data.output_data) {
      updates.output_data = JSON.stringify(data.output_data);
    }

    if (data.error_message) {
      updates.error_message = data.error_message;
    }

    const setClause = Object.keys(updates)
      .map((key, idx) => `${key} = $${idx + 1}`)
      .join(', ');

    const values = Object.values(updates);
    values.push(this.runId);

    await db.query(
      `UPDATE pipeline_runs SET ${setClause} WHERE id = $${values.length}`,
      values
    );
  }

  /**
   * Log token usage
   */
  async logTokens(operation, model, tokensConsumed, metadata = {}) {
    await TokenTracker.logUsage(
      this.userId,
      this.runId,
      operation,
      model,
      tokensConsumed,
      metadata
    );
  }

  /**
   * Update progress (0-100)
   */
  async updateProgress(progress, message = '') {
    console.log(`[Run ${this.runId}] Progress: ${progress}% - ${message}`);
    // Store progress in metadata if needed
  }

  /**
   * Execute the pipeline (must be implemented by subclasses)
   */
  async execute() {
    throw new Error('execute() must be implemented by subclass');
  }

  /**
   * Main run method
   */
  async run() {
    try {
      await this.updateStatus('running');
      const result = await this.execute();
      await this.updateStatus('completed', { output_data: result });
      return result;
    } catch (error) {
      console.error(`Pipeline run ${this.runId} failed:`, error);
      await this.updateStatus('failed', { error_message: error.message });
      throw error;
    }
  }
}

module.exports = BasePipeline;
