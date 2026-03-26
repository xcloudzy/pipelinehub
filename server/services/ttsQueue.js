/**
 * TTS Job Queue
 *
 * Sequential, in-process queue for Chatterbox TTS jobs.
 * We don't run jobs in parallel because:
 * 1. Chatterbox is a heavy ML model — single GPU/CPU resource
 * 2. Local inference can't handle concurrent requests
 *
 * Architecture:
 * - Jobs are stored in-memory with persistent metadata in a JSON file
 * - Jobs are processed ONE AT A TIME in FIFO order
 * - Each job calls the Chatterbox TTS HTTP API
 * - Audio output is saved to disk; path is stored in job result
 */

const fs = require('fs');
const path = require('path');
const fetch = globalThis.fetch || require('node-fetch');

const JOBS_FILE = path.join(__dirname, '../../data/tts_jobs.json');
const AUDIO_OUTPUT_DIR = path.join(__dirname, '../../data/tts_audio');

const CHATTERBOX_URL = process.env.CHATTERBOX_URL || 'http://localhost:8004';
const CHATTERBOX_TIMEOUT_MS = parseInt(process.env.CHATTERBOX_TIMEOUT_MS) || 300000; // 5min

// ── Job statuses ──────────────────────────────────────────────────────────────
const STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
};

// ── In-memory job store ───────────────────────────────────────────────────────
let jobs = {}; // jobId -> job object
let queue = []; // ordered list of pending jobIds
let isProcessing = false;

// ── Ensure directories ────────────────────────────────────────────────────────
function ensureDirs() {
  const dataDir = path.dirname(JOBS_FILE);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(AUDIO_OUTPUT_DIR)) fs.mkdirSync(AUDIO_OUTPUT_DIR, { recursive: true });
}

// ── Persistence ───────────────────────────────────────────────────────────────
function saveJobs() {
  ensureDirs();
  try {
    fs.writeFileSync(JOBS_FILE, JSON.stringify({ jobs, queue }, null, 2), 'utf-8');
  } catch (err) {
    console.error('[TTS Queue] Failed to persist jobs:', err.message);
  }
}

function loadJobs() {
  ensureDirs();
  if (fs.existsSync(JOBS_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf-8'));
      jobs = data.jobs || {};
      queue = data.queue || [];
      // Reset any "processing" jobs back to "pending" (crashed mid-run)
      for (const jobId of Object.keys(jobs)) {
        if (jobs[jobId].status === STATUS.PROCESSING) {
          jobs[jobId].status = STATUS.PENDING;
          if (!queue.includes(jobId)) queue.unshift(jobId);
        }
      }
      console.log(`[TTS Queue] Loaded ${Object.keys(jobs).length} jobs, ${queue.length} pending`);
    } catch (err) {
      console.error('[TTS Queue] Failed to load jobs file:', err.message);
    }
  }
}

// ── Generate audio via Chatterbox /tts endpoint ───────────────────────────────
async function callChatterbox(job) {
  const { text, voiceMode, referenceAudioFile, predefinedVoice, temperature, exaggeration, cfgWeight, seed, chunkSize } = job.params;

  // Build form body for Chatterbox /tts POST
  const formBody = {
    text,
    voice_mode: voiceMode || 'predefined',
    predefined_voice_name: predefinedVoice || 'Emily.wav',
    temperature: temperature ?? 0.8,
    exaggeration: exaggeration ?? 0.5,
    cfg_weight: cfgWeight ?? 0.5,
    seed: seed ?? 0,
    output_format: 'wav',
    split_text: true,
    chunk_size: chunkSize ?? 240,
  };

  if (voiceMode === 'reference' && referenceAudioFile) {
    formBody.voice_mode = 'reference';
    formBody.reference_audio_filename = referenceAudioFile;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHATTERBOX_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${CHATTERBOX_URL}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formBody),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Chatterbox API error ${response.status}: ${errText}`);
  }

  // Save audio to disk
  const audioBuffer = Buffer.from(await response.arrayBuffer());
  const filename = `tts_${job.id}_${Date.now()}.wav`;
  const audioPath = path.join(AUDIO_OUTPUT_DIR, filename);
  fs.writeFileSync(audioPath, audioBuffer);

  return { filename, audioPath, sizeBytes: audioBuffer.length };
}

// ── Process next job in queue ─────────────────────────────────────────────────
async function processNext() {
  if (isProcessing || queue.length === 0) return;

  isProcessing = true;
  const jobId = queue[0];
  const job = jobs[jobId];

  if (!job) {
    queue.shift();
    isProcessing = false;
    saveJobs();
    processNext();
    return;
  }

  console.log(`[TTS Queue] Processing job ${jobId} (user: ${job.userId})`);
  job.status = STATUS.PROCESSING;
  job.startedAt = new Date().toISOString();
  saveJobs();

  try {
    const result = await callChatterbox(job);

    job.status = STATUS.COMPLETED;
    job.completedAt = new Date().toISOString();
    job.result = result;
    queue.shift();

    console.log(`[TTS Queue] Job ${jobId} completed — ${result.filename}`);
  } catch (err) {
    job.status = STATUS.FAILED;
    job.completedAt = new Date().toISOString();
    job.error = err.message;
    queue.shift();

    console.error(`[TTS Queue] Job ${jobId} failed:`, err.message);
  }

  saveJobs();
  isProcessing = false;

  // Continue processing
  setImmediate(processNext);
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Submit a new TTS job. Returns the job object.
 */
function submitJob(userId, params) {
  const jobId = Date.now().toString(36) + Math.random().toString(36).slice(2);
  const job = {
    id: jobId,
    userId,
    params,
    status: STATUS.PENDING,
    createdAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
    result: null,
    error: null,
    queuePosition: queue.length + 1,
  };

  jobs[jobId] = job;
  queue.push(jobId);
  saveJobs();

  console.log(`[TTS Queue] Job ${jobId} queued (position ${job.queuePosition})`);

  // Kick off processing
  setImmediate(processNext);

  return job;
}

/**
 * Get job status + current queue position.
 */
function getJob(jobId) {
  const job = jobs[jobId];
  if (!job) return null;

  const queuePos = queue.indexOf(jobId);
  return {
    ...job,
    queuePosition: queuePos >= 0 ? queuePos + 1 : null,
    queueLength: queue.length,
  };
}

/**
 * Get all jobs for a user (most recent first).
 */
function getUserJobs(userId, limit = 20) {
  return Object.values(jobs)
    .filter((j) => j.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, limit)
    .map((j) => {
      const queuePos = queue.indexOf(j.id);
      return { ...j, queuePosition: queuePos >= 0 ? queuePos + 1 : null };
    });
}

/**
 * Get the audio file path for a completed job.
 */
function getAudioPath(jobId) {
  const job = jobs[jobId];
  if (!job || job.status !== STATUS.COMPLETED) return null;
  return job.result?.audioPath || null;
}

/**
 * Get current queue stats.
 */
function getQueueStats() {
  return {
    pending: queue.length,
    isProcessing,
    totalJobs: Object.keys(jobs).length,
  };
}

// Initialize on module load
loadJobs();

// Kick off any pending jobs from previous run
setImmediate(processNext);

module.exports = {
  submitJob,
  getJob,
  getUserJobs,
  getAudioPath,
  getQueueStats,
  STATUS,
  AUDIO_OUTPUT_DIR,
};
