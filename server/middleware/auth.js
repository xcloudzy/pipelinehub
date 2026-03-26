const jwt = require('jsonwebtoken');
const db = require('../config/database');

/**
 * Authentication middleware
 * Verifies JWT token and attaches user to request
 */
const authenticate = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7);

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Get user from database
    const result = await db.query(
      'SELECT id, email, name, role, banned_at, ban_reason, created_at FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    const user = result.rows[0];

    // Reject banned users
    if (user.banned_at !== null) {
      return res.status(403).json({ error: 'Account banned', reason: user.ban_reason });
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
};

/**
 * Check if user has active subscription
 */
const requireSubscription = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT id, plan_id, status, tokens_limit, tokens_used 
       FROM subscriptions 
       WHERE user_id = $1 
       AND status = 'active' 
       AND billing_cycle_start <= NOW() 
       AND billing_cycle_end >= NOW()
       LIMIT 1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ 
        error: 'No active subscription',
        message: 'Please subscribe to a plan to use pipelines'
      });
    }

    req.subscription = result.rows[0];
    next();
  } catch (error) {
    console.error('Subscription check error:', error);
    return res.status(500).json({ error: 'Failed to verify subscription' });
  }
};

/**
 * Admin authorization middleware
 * Requires authenticate to run first; rejects non-super_admin users
 */
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'super_admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

module.exports = {
  authenticate,
  requireSubscription,
  requireAdmin,
};
