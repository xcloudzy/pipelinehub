const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);
const { authenticate } = require('../middleware/auth');
const db = require('../config/database');

// Make sure upload dirs exist
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
const TEMP_DIR = path.join(UPLOADS_DIR, 'temp');
const JOBS_DIR = path.join(UPLOADS_DIR, 'jobs');

[UPLOADS_DIR, TEMP_DIR, JOBS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, TEMP_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

// In-memory job store
const jobs = new Map();

router.post('/', authenticate, upload.array('images'), async (req, res) => {
  try {
    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No images uploaded' });
    }

    const { 
      aspectRatio = '16:9', 
      motionType = 'Zoom In', 
      intensity = 'Medium', 
      speed = 'Medium', 
      duration = 4,
      saveClips = 'true',
      mergeVideo = 'false'
    } = req.body;

    const jobId = 'job_' + Date.now();
    const jobDir = path.join(JOBS_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    // Move files to job directory
    const jobFiles = files.map((file, i) => {
      const ext = path.extname(file.originalname);
      const newPath = path.join(jobDir, `input_${String(i).padStart(3, '0')}${ext}`);
      fs.renameSync(file.path, newPath);
      return {
        id: i,
        originalName: file.originalname,
        path: newPath,
        status: 'pending',
        outputFile: null
      };
    });

    const jobState = {
      id: jobId,
      total: jobFiles.length,
      completed: 0,
      files: jobFiles,
      status: 'processing',
      finalVideo: null,
      progress: 0,
    };
    jobs.set(jobId, jobState);

    // Start background processing
    processJob(jobId, jobState, { aspectRatio, motionType, intensity, speed, duration, saveClips, mergeVideo, jobDir, userId: req.user.id });

    res.json({ jobId });
  } catch (error) {
    console.error('Error starting job:', error);
    res.status(500).json({ error: 'Failed to start job' });
  }
});

router.get('/status/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  res.json(job);
});

// Serve output files statically for preview
router.get('/download/:jobId/:filename', (req, res) => {
  const filePath = path.join(JOBS_DIR, req.params.jobId, req.params.filename);
  if (fs.existsSync(filePath)) {
    res.download(filePath);
  } else {
    res.status(404).json({ error: 'File not found' });
  }
});

async function processJob(jobId, jobState, config) {
  try {
    const w = config.aspectRatio === '16:9' ? 1920 : 1080;
    const h = config.aspectRatio === '16:9' ? 1080 : 1920;
    const fps = 25;
    const durationNum = parseInt(config.duration, 10) || 4;
    const frames = durationNum * fps;

    let intensityVal = 1.3; // max zoom
    if (config.intensity === 'Low') intensityVal = 1.15;
    if (config.intensity === 'High') intensityVal = 1.5;

    let speedVal = 0.002;
    if (config.speed === 'Slow') speedVal = 0.001;
    if (config.speed === 'Fast') speedVal = 0.004;

    const outputClips = [];

    for (let i = 0; i < jobState.files.length; i++) {
      const file = jobState.files[i];
      file.status = 'processing';
      
      // Update progress
      let currentProgress = Math.floor((i / jobState.total) * 100);
      jobState.progress = currentProgress;

      const outName = `clip_${String(i).padStart(3, '0')}.mp4`;
      const outPath = path.join(config.jobDir, outName);

      // Determine motion for Random
      let currentMotion = config.motionType;
      if (currentMotion === 'Random') {
        const motions = ['Zoom In', 'Zoom Out', 'Pan Left → Right', 'Pan Right → Left'];
        currentMotion = motions[Math.floor(Math.random() * motions.length)];
      }

      // Build filtergraph
      const scaleFilter = `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}[scaled]`;
      let zoompanFilter = '';

      const baseZoom = intensityVal;
      const zoomSpeed = (baseZoom - 1) / frames;

            if (currentMotion === 'Random') {
        const motions = ['Zoom In', 'Zoom Out', 'Pan Left → Right', 'Pan Right → Left'];
        currentMotion = motions[Math.floor(Math.random() * motions.length)];
      }

      if (currentMotion === 'Zoom In') {
        zoompanFilter = `[scaled]zoompan=z='min(1+(${baseZoom}-1)*(on/${frames}),${baseZoom})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}`;
      } else if (currentMotion === 'Zoom Out') {
        zoompanFilter = `[scaled]zoompan=z='max(${baseZoom}-(${baseZoom}-1)*(on/${frames}),1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}`;
      } else if (currentMotion === 'Pan Left → Right') {
        zoompanFilter = `[scaled]zoompan=z=${baseZoom}:x='(iw-iw/zoom)*(on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}`;
      } else if (currentMotion === 'Pan Right → Left') {
        zoompanFilter = `[scaled]zoompan=z=${baseZoom}:x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}`;
      } else {
        zoompanFilter = `[scaled]zoompan=z='min(zoom+0.002,1.5)':d=${frames}:s=${w}x${h}`;
      }

      const cmd = `ffmpeg -y -loop 1 -i "${file.path}" -t ${durationNum} -vf "${scaleFilter};${zoompanFilter}" -c:v libx264 -pix_fmt yuv420p -r ${fps} "${outPath}"`;

      try {
        await execPromise(cmd);
        file.status = 'done';
        file.outputFile = outName;
        outputClips.push(outPath);
      } catch (err) {
        console.error(`FFmpeg error on file ${file.path}:`, err);
        file.status = 'error';
      }

      jobState.completed += 1;
    }

    // Merge if requested
    if (config.mergeVideo === 'true' && outputClips.length > 0) {
      jobState.status = 'merging';
      const concatListPath = path.join(config.jobDir, 'concat.txt');
      const concatContent = outputClips.map(c => `file '${path.basename(c)}'`).join('\\n');
      fs.writeFileSync(concatListPath, concatContent);

      const finalVideoName = 'final_video.mp4';
      const finalVideoPath = path.join(config.jobDir, finalVideoName);

      const concatCmd = `ffmpeg -y -f concat -safe 0 -i "${concatListPath}" -c copy "${finalVideoPath}"`;
      try {
        await execPromise(concatCmd);
        jobState.finalVideo = finalVideoName;
      } catch (err) {
        console.error('Concat error:', err);
      }
    }

    // Cleanup individual clips if saveClips is false
    if (config.saveClips === 'false') {
      outputClips.forEach(clip => {
        if (fs.existsSync(clip)) fs.unlinkSync(clip);
      });
      jobState.files.forEach(f => { f.outputFile = null; });
    }

    jobState.status = 'done';
    jobState.progress = 100;

    // Auto-save project
    if (config.userId) {
      try {
        const imageCount = jobState.files.length;
        await db.query(
          `INSERT INTO projects (user_id, type, title, summary, metadata)
           VALUES ($1, 'image_to_video', $2, $3, $4)`,
          [
            config.userId,
            `Image to Video — ${new Date().toLocaleDateString()}`,
            `Converted ${imageCount} image${imageCount !== 1 ? 's' : ''} to video`,
            JSON.stringify({ jobId: config.jobId || jobState.id, imageCount, aspectRatio: config.aspectRatio, motionType: config.motionType }),
          ]
        );
      } catch (dbErr) {
        console.error('Failed to save project:', dbErr);
      }
    }
  } catch (globalErr) {
    console.error('Global job error:', globalErr);
    jobState.status = 'error';
  }
}

module.exports = router;