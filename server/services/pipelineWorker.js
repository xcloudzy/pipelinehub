const { pipelineQueue } = require('./queueService');
const db = require('../config/database');

// Import pipeline implementations
const YouTubeScriptPipeline = require('../pipelines/YouTubeScriptPipeline');
const VoiceClonePipeline = require('../pipelines/VoiceClonePipeline');
const VideoGeneratorPipeline = require('../pipelines/VideoGeneratorPipeline');

// Map pipeline types to their implementations
const PIPELINE_IMPLEMENTATIONS = {
  youtube_script: YouTubeScriptPipeline,
  voice_clone: VoiceClonePipeline,
  video_generator: VideoGeneratorPipeline,
};

/**
 * Process pipeline execution jobs
 */
pipelineQueue.process(async (job) => {
  const { runId, userId, pipelineId, pipelineType, config, inputData } = job.data;

  console.log(`\n${'='.repeat(60)}`);
  console.log(`Processing Pipeline Run #${runId}`);
  console.log(`Type: ${pipelineType}`);
  console.log(`User: ${userId}`);
  console.log(`${'='.repeat(60)}\n`);

  // Get pipeline implementation
  const PipelineClass = PIPELINE_IMPLEMENTATIONS[pipelineType];

  if (!PipelineClass) {
    throw new Error(`No implementation found for pipeline type: ${pipelineType}`);
  }

  // Create and execute pipeline
  const pipeline = new PipelineClass(runId, userId, config, inputData);
  const result = await pipeline.run();

  console.log(`\n✓ Pipeline run #${runId} completed successfully\n`);

  return result;
});

/**
 * Start the worker
 */
function startWorker() {
  console.log(`
╔═══════════════════════════════════════╗
║     PipelineHub Worker Started        ║
╚═══════════════════════════════════════╝

Listening for pipeline execution jobs...
Available pipeline types:
${Object.keys(PIPELINE_IMPLEMENTATIONS).map(type => `  - ${type}`).join('\n')}

Worker is ready!
  `);
}

// Handle graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, closing worker...');
  await pipelineQueue.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, closing worker...');
  await pipelineQueue.close();
  process.exit(0);
});

// Start if run directly
if (require.main === module) {
  startWorker();
}

module.exports = { startWorker };
