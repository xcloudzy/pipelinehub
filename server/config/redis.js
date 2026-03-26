const redis = require('redis');
require('dotenv').config();

let client;

try {
  client = redis.createClient({
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
  });

  client.on('error', (err) => {
    console.warn('Redis error (non-fatal):', err.message);
  });

  client.on('connect', () => {
    console.log('✓ Redis connected');
  });
} catch (err) {
  console.warn('Redis not available, some features may be limited');
  client = null;
}

module.exports = client;
