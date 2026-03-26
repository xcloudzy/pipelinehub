/**
 * TTS Routes — Chatterbox integration with sequential job queue
 *
 * POST /api/tts/submit        — submit a TTS job
 * GET  /api/tts/job/:id       — get job status / progress
 * GET  /api/tts/jobs          — list user's jobs
 * GET  /api/tts/audio/:id     — download/stream completed audio
 * GET  /api/tts/queue         — queue stats (admin info)
 * POST /api/tts/script/:sid   — submit TTS job from a script pipeline session
 */

const { Router } = require('express');
const path = require('path');
const fs = require('fs');
const { authenticate } = require('../middleware/auth');
const { hasEnoughTokens, deductTokens } = require('../services/tokenService');
const {
  submitJob,
  getJob,
  getUserJobs,
  getAudioPath,
  getQueueStats,
  STATUS,
} = require('../services/ttsQueue');

const router = Router();

const TTS_TOKEN_COST_PER_CHAR = 0.5; // tokens per character of text
const TTS_MIN_COST = 50;

function estimateCost(text) {
  return Math.max(TTS_MIN_COST, Math.floor(text.length * TTS_TOKEN_COST_PER_CHAR));
}

// ─── POST /api/tts/submit ─────────────────────────────────────────────────────
router.post('/submit', authenticate, async (req, res) => {
  const {
    text,
    voiceMode = 'predefined',
    predefinedVoice,
    referenceAudioFile,
    temperature,
    exaggeration,
    cfgWeight,
    seed,
    chunkSize,
  } = req.body;

  if (!text || text.trim().length < 5) {
    return res.status(400).json({ success: false, error: 'Text is required (min 5 characters)' });
  }

  if (text.length > 50000) {
    return res.status(400).json({ success: false, error: 'Text too long. Max 50,000 characters.' });
  }

  const tokenCost = estimateCost(text);
  const hasTokens = await hasEnoughTokens(req.user.id, tokenCost);
  if (!hasTokens) {
    return res.status(402).json({
      success: false,
      error: `Insufficient tokens. This job requires ~${tokenCost} tokens. Please upgrade your plan.`,
      required: tokenCost,
    });
  }

  const params = {
    text: text.trim(),
    voiceMode,
    predefinedVoice,
    referenceAudioFile,
    temperature: temperature !== undefined ? parseFloat(temperature) : 0.8,
    exaggeration: exaggeration !== undefined ? parseFloat(exaggeration) : 0.5,
    cfgWeight: cfgWeight !== undefined ? parseFloat(cfgWeight) : 0.5,
    seed: seed !== undefined ? parseInt(seed) : 0,
    chunkSize: chunkSize !== undefined ? parseInt(chunkSize) : 240,
    estimatedTokenCost: tokenCost,
  };

  const job = submitJob(req.user.id, params);

  // Deduct tokens upfront
  await deductTokens(req.user.id, tokenCost, 'tts_generation', {
    textLength: text.length,
    jobId: job.id,
  });

  res.json({
    success: true,
    job: {
      id: job.id,
      status: job.status,
      queuePosition: job.queuePosition,
      createdAt: job.createdAt,
      estimatedTokenCost: tokenCost,
    },
  });
});

// ─── POST /api/tts/script/:sid ────────────────────────────────────────────────
// Submit a TTS job from a finalized script pipeline session
router.post('/script/:sid', authenticate, async (req, res) => {
  // Import pipelineState from scriptPipeline — we'll use the session's finalScript
  // Since they're in separate modules, the user can pass the script directly too
  const { script, voiceMode, predefinedVoice, referenceAudioFile } = req.body;

  if (!script || script.trim().length < 10) {
    return res.status(400).json({ success: false, error: 'Script text is required' });
  }

  const tokenCost = estimateCost(script);
  const hasTokens = await hasEnoughTokens(req.user.id, tokenCost);
  if (!hasTokens) {
    return res.status(402).json({
      success: false,
      error: `Insufficient tokens (~${tokenCost} required).`,
      required: tokenCost,
    });
  }

  const params = {
    text: script.trim(),
    voiceMode: voiceMode || 'predefined',
    predefinedVoice: predefinedVoice || 'Emily.wav',
    referenceAudioFile,
    temperature: 0.8,
    exaggeration: 0.5,
    cfgWeight: 0.5,
    seed: 0,
    chunkSize: 240,
    estimatedTokenCost: tokenCost,
    sourceType: 'script_pipeline',
    sourceSid: req.params.sid,
  };

  const job = submitJob(req.user.id, params);
  await deductTokens(req.user.id, tokenCost, 'tts_from_script', { scriptLength: script.length, jobId: job.id });

  res.json({
    success: true,
    job: {
      id: job.id,
      status: job.status,
      queuePosition: job.queuePosition,
      createdAt: job.createdAt,
      estimatedTokenCost: tokenCost,
    },
  });
});

// ─── GET /api/tts/job/:id ─────────────────────────────────────────────────────
router.get('/job/:id', authenticate, (req, res) => {
  const job = getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ success: false, error: 'Job not found' });
  }
  if (job.userId !== req.user.id) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }

  res.json({ success: true, job: sanitizeJob(job) });
});

// ─── GET /api/tts/jobs ────────────────────────────────────────────────────────
router.get('/jobs', authenticate, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const userJobs = getUserJobs(req.user.id, limit);
  res.json({ success: true, jobs: userJobs.map(sanitizeJob) });
});

// ─── GET /api/tts/audio/:id ───────────────────────────────────────────────────
router.get('/audio/:id', authenticate, (req, res) => {
  const job = getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ success: false, error: 'Job not found' });
  }
  if (job.userId !== req.user.id) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }
  if (job.status !== STATUS.COMPLETED) {
    return res.status(400).json({
      success: false,
      error: `Job is not completed yet (status: ${job.status})`,
    });
  }

  const audioPath = getAudioPath(req.params.id);
  if (!audioPath || !fs.existsSync(audioPath)) {
    return res.status(404).json({ success: false, error: 'Audio file not found on disk' });
  }

  const filename = path.basename(audioPath);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Content-Length', fs.statSync(audioPath).size);

  const stream = fs.createReadStream(audioPath);
  stream.pipe(res);
});

// ─── GET /api/tts/queue ───────────────────────────────────────────────────────
router.get('/queue', authenticate, (req, res) => {
  res.json({ success: true, stats: getQueueStats() });
});

// ─── Sanitize job for API response (remove internal paths) ───────────────────
function sanitizeJob(job) {
  const { result, ...rest } = job;
  return {
    ...rest,
    result: result
      ? {
          filename: result.filename,
          sizeBytes: result.sizeBytes,
        }
      : null,
  };
}

module.exports = router;
