// Secure first-admin creation: npm run create-admin
require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcrypt');
const { pool } = require('../config/database');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((r) => rl.question(q, r));

(async () => {
  try {
    const [[role]] = await pool.query("SELECT role_id FROM roles WHERE role_name='Admin'");
    if (!role) throw new Error('Run database/seed.sql first (roles missing).');
    const full_name = (await ask('Full name: ')).trim();
    const username = (await ask('Username: ')).trim();
    const email = (await ask('Email: ')).trim().toLowerCase();
    const password = await ask('Password (min 10 chars; visible as you type): ');
    if (password.length < 10) throw new Error('Password must be at least 10 characters.');
    const hash = await bcrypt.hash(password, 12);
    await pool.query(
      'INSERT INTO users (role_id, full_name, username, email, password, status) VALUES (?,?,?,?,?,"active")',
      [role.role_id, full_name, username, email, hash]
    );
    console.log('Admin account created.');
  } catch (e) {
    console.error('Failed:', e.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await pool.end();
  }
})();
