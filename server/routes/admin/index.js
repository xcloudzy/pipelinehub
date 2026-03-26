const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../../middleware/auth');

const usersRoutes = require('./users');
const subscriptionsRoutes = require('./subscriptions');
const analyticsRoutes = require('./analytics');
const pipelinesRoutes = require('./pipelines');
const announcementsRoutes = require('./announcements');
const auditLogRoutes = require('./auditLog');

// Apply auth middleware to all admin sub-routes
router.use(authenticate, requireAdmin);

router.use('/users', usersRoutes);
router.use('/subscriptions', subscriptionsRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/announcements', announcementsRoutes);
router.use('/audit-log', auditLogRoutes);
router.use('/', pipelinesRoutes);

module.exports = router;
