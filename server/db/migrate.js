const fs = require('fs');
const path = require('path');
const db = require('../config/database');

async function migrate() {
  try {
    console.log('Starting database migration...\n');

    // Read schema file
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');

    // Execute schema
    console.log('Creating tables...');
    await db.query(schema);
    console.log('✓ Tables created successfully\n');

    // Read seeds file
    const seedsPath = path.join(__dirname, 'seeds.sql');
    const seeds = fs.readFileSync(seedsPath, 'utf8');

    // Execute seeds
    console.log('Inserting seed data...');
    await db.query(seeds);
    console.log('✓ Seed data inserted successfully\n');

    console.log('Migration completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

migrate();
