// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EXTENSION_CORE } from './roms.js';

/**
 * Uploads are enabled only when an ADMIN_TOKEN is configured. This keeps the
 * feature opt-in and safe-by-default (no token -> no write access).
 * @param {NodeJS.ProcessEnv} [env]
 */
export function isUploadEnabled(env = process.env) {
  return Boolean(env.ADMIN_TOKEN);
}

/**
 * Timing-safe check of the admin token supplied via `X-Admin-Token` header or
 * an `Authorization: Bearer <token>` header.
 * @param {{ headers: Record<string, string | string[] | undefined> }} req
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {boolean}
 */
export function verifyAdminToken(req, env = process.env) {
  const secret = env.ADMIN_TOKEN;
  if (!secret) return false;
  const header = String(req.headers['x-admin-token'] || '');
  const auth = String(req.headers['authorization'] || '');
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : '';
  const provided = header || bearer;
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(String(secret), 'utf8');
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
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
