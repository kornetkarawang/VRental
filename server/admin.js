// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EXTENSION_CORE } from './roms.js';

/**
 * Hardcoded admin password, stored ONLY as a scrypt hash (never plaintext).
 * The client sends the password; the server verifies it against this hash.
 * Format: scrypt$<saltHex>$<hashHex>  (params N=16384,r=8,p=1,keylen=32).
 *
 * Rotate it by running:  node scripts/hash-password.mjs "NewPassword"
 * and pasting the output below.
 */
const ADMIN_PASSWORD_HASH =
  'scrypt$1312c9c879628aa35936179f904fa082$3418ea0632c44ca66eb742bc35f0bfe6f31cf680e96fcbf84ef864003ae2f683';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

/**
 * Verifies a candidate password against the embedded scrypt hash (timing-safe).
 * @param {string} candidate
 * @returns {boolean}
 */
export function verifyPasswordHash(candidate) {
  const parts = ADMIN_PASSWORD_HASH.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !candidate) return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  const derived = crypto.scryptSync(String(candidate), salt, expected.length, SCRYPT_PARAMS);
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Uploads are always enabled because a built-in admin password is configured.
 * Setting ADMIN_TOKEN additionally allows that token as an alternative secret.
 * @param {NodeJS.ProcessEnv} [env]
 */
export function isUploadEnabled(env = process.env) {
  return Boolean(ADMIN_PASSWORD_HASH) || Boolean(env.ADMIN_TOKEN);
}

/** Extracts the admin secret from X-Admin-Token or Authorization: Bearer. */
function extractSecret(/** @type {{ headers: Record<string, string | string[] | undefined> }} */ req) {
  const header = String(req.headers['x-admin-token'] || '');
  const auth = String(req.headers['authorization'] || '');
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : '';
  return header || bearer;
}

/**
 * Authorizes a request by the provided secret: it must match either the
 * hardcoded admin password (scrypt) or the optional ADMIN_TOKEN env value.
 * @param {{ headers: Record<string, string | string[] | undefined> }} req
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {boolean}
 */
export function verifyAdminToken(req, env = process.env) {
  const provided = extractSecret(req);
  if (!provided) return false;

  if (verifyPasswordHash(provided)) return true;

  const envToken = env.ADMIN_TOKEN;
  if (envToken) {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(String(envToken), 'utf8');
    if (a.length === b.length) {
      try {
        return crypto.timingSafeEqual(a, b);
      } catch {
        return false;
      }
    }
  }
  return false;
}

// Only letters, digits, spaces and a few safe punctuation marks; no path
// separators, control chars or leading dots (blocks traversal & hidden files).
const SAFE_NAME = /^[A-Za-z0-9 .()\[\]_+-]+$/;

/**
 * Sanitizes a user-supplied ROM filename: keeps basename, rejects path
 * traversal / hidden files, enforces length, and allows only recognized ROM
 * extensions. Returns the safe filename or null if rejected.
 * @param {string} raw
 * @returns {string | null}
 */
export function sanitizeRomFilename(raw) {
  const base = path.basename(String(raw || ''))
    .replace(/[\x00-\x1f]/g, '')
    .trim();
  if (!base || base.length > 180) return null;
  if (base.startsWith('.')) return null;
  if (!SAFE_NAME.test(base)) return null;
  const ext = path.extname(base).slice(1).toLowerCase();
  if (!ext || !EXTENSION_CORE[ext]) return null;
  return base;
}

/**
 * The PS1 BIOS file the emulator loads (`/bios/scph5501.bin`). Admin BIOS uploads
 * are always written to this exact filename so the running game picks it up.
 */
export const BIOS_FILENAME = 'scph5501.bin';

// Recognized BIOS/firmware extensions (lowercase, no dot). PS1 dumps are .bin;
// a few other extensions are tolerated for padded/alternate dumps.
const BIOS_EXTENSIONS = new Set(['bin', 'rom', 'dat', 'md', 'img', 'exe', 'scph']);

/**
 * Checks whether a user-supplied file looks like a BIOS (valid extension).
 * The stored filename is fixed to BIOS_FILENAME, so this is only a sanity gate.
 * @param {string} raw
 * @returns {boolean}
 */
export function isAllowedBiosName(raw) {
  const ext = path.extname(path.basename(String(raw || ''))).slice(1).toLowerCase();
  return BIOS_EXTENSIONS.has(ext);
}

/**
 * Streams a request body to a file, aborting (and deleting) if it exceeds
 * maxBytes. Manual write loop so we can enforce the cap without buffering the
 * whole upload in memory and without double-consuming the stream.
 *
 * @param {import('node:stream').Readable} req
 * @param {string} destPath
 * @param {number} maxBytes
 * @returns {Promise<number>} bytes written
 */
export function streamToFile(req, destPath, maxBytes) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    let settled = false;
    const out = fs.createWriteStream(destPath);

    /** @param {Error & { code?: string }} err */
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try {
        out.destroy();
      } catch {
        /* ignore */
      }
      req.destroy();
      fs.unlink(destPath, () => {});
      reject(err);
    };

    out.on('error', fail);
    req.on('error', fail);

    req.on('data', (chunk) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        const err = /** @type {Error & { code?: string }} */ (new Error('PAYLOAD_TOO_LARGE'));
        err.code = 'PAYLOAD_TOO_LARGE';
        fail(err);
        return;
      }
      if (!out.write(chunk)) req.pause();
    });

    out.on('drain', () => {
      if (!settled) req.resume();
    });

    req.on('end', () => {
      if (settled) return;
      out.end(() => {
        if (settled) return;
        settled = true;
        resolve(bytes);
      });
    });
  });
}
