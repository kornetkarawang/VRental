import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { isUploadEnabled, sanitizeRomFilename, streamToFile, verifyAdminToken } from './admin.js';

test('sanitizeRomFilename accepts real ROM names and blocks traversal/unknown types', () => {
  assert.equal(sanitizeRomFilename('Tekken 3 (USA).chd'), 'Tekken 3 (USA).chd');
  assert.equal(sanitizeRomFilename('deep/dir/rom.gba'), 'rom.gba'); // basename only
  assert.equal(sanitizeRomFilename('../../etc/passwd'), null);       // no known ext
  assert.equal(sanitizeRomFilename('malware.sh'), null);             // unsupported ext
  assert.equal(sanitizeRomFilename('.hidden.chd'), null);            // hidden file
  assert.equal(sanitizeRomFilename(''), null);
  assert.equal(sanitizeRomFilename('bad\x00name.chd'), 'badname.chd'); // control char stripped, still valid
});

test('isUploadEnabled + verifyAdminToken gate on ADMIN_TOKEN', () => {
  assert.equal(isUploadEnabled({}), false);
  assert.equal(isUploadEnabled({ ADMIN_TOKEN: 's3cr3t' }), true);

  assert.equal(verifyAdminToken({ headers: {} }, { ADMIN_TOKEN: 's3cr3t' }), false);
  assert.equal(verifyAdminToken({ headers: { 'x-admin-token': 's3cr3t' } }, { ADMIN_TOKEN: 's3cr3t' }), true);
  assert.equal(verifyAdminToken({ headers: { authorization: 'Bearer s3cr3t' } }, { ADMIN_TOKEN: 's3cr3t' }), true);
  assert.equal(verifyAdminToken({ headers: { 'x-admin-token': 'wrong' } }, { ADMIN_TOKEN: 's3cr3t' }), false);
  // No server secret configured -> always unauthorized
  assert.equal(verifyAdminToken({ headers: { 'x-admin-token': 'anything' } }, {}), false);
});

test('streamToFile writes the body and reports byte count', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrental-up-'));
  const dest = path.join(dir, 'game.chd');
  const stream = Readable.from([Buffer.from('hello '), Buffer.from('rom')]);
  const bytes = await streamToFile(stream, dest, 1024);
  assert.equal(bytes, 9);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'hello rom');
});

test('streamToFile aborts and removes the file when over the size cap', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrental-up-'));
  const dest = path.join(dir, 'big.chd');
  const big = Buffer.alloc(4096, 'x');
  const stream = Readable.from([big, big, big]);
  await assert.rejects(
    () => streamToFile(stream, dest, 1000),
    (err) => (err as { code?: string })?.code === 'PAYLOAD_TOO_LARGE',
  );
  // give the async unlink a tick, then confirm no leftover file
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(fs.existsSync(dest), false);
});
