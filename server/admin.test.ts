import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { isUploadEnabled, sanitizeRomFilename, streamToFile, verifyAdminToken, verifyPasswordHash, isAllowedBiosName, BIOS_FILENAME } from './admin.js';

test('isAllowedBiosName accepts BIOS dumps and rejects other types', () => {
  assert.equal(BIOS_FILENAME, 'scph5501.bin');
  assert.equal(isAllowedBiosName('SCPH-5501.BIN'), true);
  assert.equal(isAllowedBiosName('deep/dir/scph5500.bin'), true); // basename only
  assert.equal(isAllowedBiosName('bios.rom'), true);
  assert.equal(isAllowedBiosName('notes.txt'), false);
  assert.equal(isAllowedBiosName('game.chd'), false);
  assert.equal(isAllowedBiosName('noext'), false);
});

test('sanitizeRomFilename accepts real ROM names and blocks traversal/unknown types', () => {
  assert.equal(sanitizeRomFilename('Tekken 3 (USA).chd'), 'Tekken 3 (USA).chd');
  assert.equal(sanitizeRomFilename('deep/dir/rom.gba'), 'rom.gba'); // basename only
  assert.equal(sanitizeRomFilename('../../etc/passwd'), null);       // no known ext
  assert.equal(sanitizeRomFilename('malware.sh'), null);             // unsupported ext
  assert.equal(sanitizeRomFilename('.hidden.chd'), null);            // hidden file
  assert.equal(sanitizeRomFilename(''), null);
  assert.equal(sanitizeRomFilename('bad\x00name.chd'), 'badname.chd'); // control char stripped, still valid
});

test('isUploadEnabled is on (built-in password) and ADMIN_TOKEN is an alternative secret', () => {
  assert.equal(isUploadEnabled({}), true); // hardcoded admin password
  assert.equal(isUploadEnabled({ ADMIN_TOKEN: 's3cr3t' }), true);

  // Wrong secret with no env token -> denied
  assert.equal(verifyAdminToken({ headers: {} }, {}), false);
  assert.equal(verifyAdminToken({ headers: { 'x-admin-token': 'wrong' } }, {}), false);
  // Valid ADMIN_TOKEN env secret -> allowed
  assert.equal(verifyAdminToken({ headers: { 'x-admin-token': 's3cr3t' } }, { ADMIN_TOKEN: 's3cr3t' }), true);
  assert.equal(verifyAdminToken({ headers: { authorization: 'Bearer s3cr3t' } }, { ADMIN_TOKEN: 's3cr3t' }), true);
});

test('verifyAdminToken accepts the hardcoded admin password via scrypt', () => {
  assert.equal(verifyPasswordHash('Karawang@2026'), true);
  assert.equal(verifyPasswordHash('Karawang@2025'), false);
  assert.equal(verifyPasswordHash(''), false);

  assert.equal(verifyAdminToken({ headers: { 'x-admin-token': 'Karawang@2026' } }, {}), true);
  assert.equal(verifyAdminToken({ headers: { authorization: 'Bearer Karawang@2026' } }, {}), true);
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
