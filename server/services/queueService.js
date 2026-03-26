const Queue = require('bull');

let pipelineQueue;

try {
  // Create queues for different pipeline types
  pipelineQueue = new Queue('pipeline-execution', {
    redis: {
      host: process.env.REDIS_HOST || 'localhost',
      port: process.env.REDIS_PORT || 6379,
    },
  });

  // Queue event handlers
  pipelineQueue.on('completed', (job, result) => {
    console.log(`✓ Job ${job.id} completed:`, result);
  });

  pipelineQueue.on('failed', (job, err) => {
    console.error(`✗ Job ${job.id} failed:`, err.message);
  });

  pipelineQueue.on('active', (job) => {
    console.log(`→ Job ${job.id} started processing`);
  });

  console.log('✓ Bull queue initialized');
} catch (err) {
  console.warn('⚠️  Redis/Bull not available - pipeline execution will be synchronous');
  pipelineQueue = null;
}

/**
 * Add a pipeline execution job to the queue
 */
async function queuePipelineExecution(data) {
  if (!pipelineQueue) {
    // Fallback: execute synchronously without queue
    console.warn('Executing pipeline synchronously (Redis not available)');
    return {
      id: `sync-${Date.now()}`,
      data,
      sync: true,
    };
  }

  const job = await pipelineQueue.add(data, {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: 100,
    removeOnFail: 200,
  });

  return job;
}

/**
 * Get job status
 */
async function getJobStatus(jobId) {
  if (!pipelineQueue) {
    return null;
  }

  const job = await pipelineQueue.getJob(jobId);
  if (!job) return null;

  const state = await job.getState();
  const progress = job.progress();

  return {
    id: job.id,
    state,
    progress,
    data: job.data,
    returnvalue: job.returnvalue,
    failedReason: job.failedReason,
  };
}

module.exports = {
  pipelineQueue,
  queuePipelineExecution,
  getJobStatus,
};
