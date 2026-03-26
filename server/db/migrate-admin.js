const db = require('../config/database');

async function migrate() {
  try {
    console.log('Starting admin access control migration...\n');

    // 1.1 Add role, banned_at, ban_reason columns to users table
    console.log('Adding role, banned_at, ban_reason columns to users table...');
    await db.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS role VARCHAR(50) NOT NULL DEFAULT 'normal_user',
        ADD COLUMN IF NOT EXISTS banned_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS ban_reason TEXT;
    `);
    console.log('✓ users table columns added\n');

    // 1.4 Add indexes on users.role and users.banned_at
    console.log('Adding indexes on users.role and users.banned_at...');
    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
      CREATE INDEX IF NOT EXISTS idx_users_banned_at ON users(banned_at);
    `);
    console.log('✓ users indexes created\n');

    // 1.2 Create audit_logs table
    console.log('Creating audit_logs table...');
    await db.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        admin_user_id INTEGER NOT NULL REFERENCES users(id),
        action_type VARCHAR(100) NOT NULL,
        target_entity VARCHAR(100) NOT NULL,
        target_entity_id INTEGER,
        before_state JSONB,
        after_state JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_user_id ON audit_logs(admin_user_id);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_action_type ON audit_logs(action_type);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
    `);
    console.log('✓ audit_logs table and indexes created\n');

    // 1.3 Create announcements table
    console.log('Creating announcements table...');
    await db.query(`
      CREATE TABLE IF NOT EXISTS announcements (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        severity VARCHAR(20) NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
        active BOOLEAN NOT NULL DEFAULT true,
        expires_at TIMESTAMP,
        created_by INTEGER NOT NULL REFERENCES users(id),
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_announcements_active ON announcements(active);
      CREATE INDEX IF NOT EXISTS idx_announcements_expires_at ON announcements(expires_at);
    `);
    console.log('✓ announcements table and indexes created\n');

    console.log('Admin access control migration completed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
}

migrate();
