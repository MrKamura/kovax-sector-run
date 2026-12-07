const { Pool } = require('pg');
require('dotenv').config({ path: '.env.local' });

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'kovax_game',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres'
});

async function check() {
  try {
    const ach = await pool.query('SELECT COUNT(*) as count FROM achievements');
    console.log('Achievements seeded: ' + ach.rows[0].count);

    const ua = await pool.query('SELECT COUNT(*) as count FROM user_achievements');
    console.log('User achievements rows: ' + ua.rows[0].count);

    const ls = await pool.query('SELECT COUNT(*) as count FROM user_login_streaks');
    console.log('Login streak rows: ' + ls.rows[0].count);

    const col = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'players' AND column_name = 'last_offline_progress_at'"
    );
    console.log('Offline progress column exists: ' + (col.rows.length > 0));

    const sample = await pool.query('SELECT key, name, category FROM achievements ORDER BY sort_order LIMIT 5');
    console.log('\nSample achievements:');
    sample.rows.forEach(r => console.log('  ' + r.key + ' | ' + r.name + ' | ' + r.category));

    await pool.end();
    process.exit(0);
  } catch (e) {
    console.error('Error: ' + e.message);
    await pool.end();
    process.exit(1);
  }
}

check();