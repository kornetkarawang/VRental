#!/usr/bin/env node
// Generates a scrypt admin-password hash for server/admin.js (ADMIN_PASSWORD_HASH).
// Usage:  node scripts/hash-password.mjs "YourNewPassword"
// Then paste the printed `scrypt$...` value into ADMIN_PASSWORD_HASH in server/admin.js.
import crypto from 'node:crypto';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/hash-password.mjs "<password>"');
  process.exit(1);
}

const salt = crypto.randomBytes(16);
const hash = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
console.log(`scrypt$${salt.toString('hex')}$${hash.toString('hex')}`);
