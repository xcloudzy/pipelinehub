const express = require('express');
const cors = require('cors');
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const authRoutes = require('./routes/auth');
const passwordResetRoutes = require('./routes/passwordReset');
const pipelineRoutes = require('./routes/pipelines');
const subscriptionRoutes = require('./routes/subscriptions');
const usageRoutes = require('./routes/usage');
const scriptPipelineRoutes = require('./routes/scriptPipeline');
const imageToVideoRoutes = require('./routes/imageToVideo');
const projectRoutes = require('./routes/projects');
const stripeService = require('./services/stripeService');
const adminRouter = require('./routes/admin/index');
const announcementsRoutes = require('./routes/announcements');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    version: '0.1.0'
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/auth', passwordResetRoutes);
app.use('/api/pipelines', pipelineRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/usage', usageRoutes);
app.use('/api/script-pipeline', scriptPipelineRoutes);
app.use('/api/image-to-video', imageToVideoRoutes);
app.use('/api/projects', projectRoutes);

// Public routes
app.use('/api/announcements', announcementsRoutes);

// Admin routes (protected by authenticate + requireAdmin at router level)
app.use('/api/admin', adminRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔═══════════════════════════════════════╗
║       PipelineHub API Server          ║
╚═══════════════════════════════════════╝

✓ Server running on port ${PORT}
✓ Environment: ${process.env.NODE_ENV || 'development'}
✓ Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:3001'}

API Endpoints:
  POST   /api/auth/register
  POST   /api/auth/login
  GET    /api/auth/me
  
  GET    /api/pipelines/types
  GET    /api/pipelines
  POST   /api/pipelines
  POST   /api/pipelines/:id/run
  GET    /api/pipelines/:id/runs
  
  POST   /api/script-pipeline/generate
  POST   /api/script-pipeline/review
  POST   /api/script-pipeline/regenerate
  POST   /api/script-pipeline/finalize
  
  GET    /api/subscriptions/plans
  POST   /api/subscriptions/subscribe
  GET    /api/subscriptions/current
  
  GET    /api/usage/stats
  GET    /api/usage/history

Ready to accept requests!
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  process.exit(0);
});
