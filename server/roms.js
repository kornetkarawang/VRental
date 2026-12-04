// @ts-check
import fs from 'node:fs';
import path from 'node:path';

/**
 * @typedef {import('../src/game/types').GameCatalogItem} GameCatalogItem
 */

/**
 * Maps a ROM file extension to its EmulatorJS core name.
 * PS1 formats (chd/cue/bin/iso/pbp) are the primary target of RentalPS Virtual.
 * @type {Record<string, string>}
 */
export const EXTENSION_CORE = {
  // PlayStation 1
  chd: 'psx',
  cue: 'psx',
  bin: 'psx',
  iso: 'psx',
  pbp: 'psx',
  // Game Boy family
  gb: 'gb',
  gbc: 'gbc',
  gba: 'gba',
  // Nintendo
  nes: 'nes',
  fds: 'fds',
  sfc: 'snes',
  smc: 'snes',
  n64: 'n64',
  z64: 'n64',
  v64: 'n64',
  // Sega
  md: 'segaMD',
  gen: 'segaMD',
  smd: 'segaMD',
  sms: 'segaSMS',
  gg: 'segaGG',
  // NEC / others
  pce: 'pce',
};

/** Extensions we accept as playable ROMs. */
export const ROM_EXTENSIONS = Object.keys(EXTENSION_CORE);

/**
 * Human-friendly display title derived from a ROM filename.
 * Strips the extension, normalizes separators, and trims noise.
 * @param {string} filename
 * @returns {string}
 */
export function titleFromFilename(filename) {
  const base = filename.replace(/\.[^.]+$/, '');
  return base
    .replace(/\(.*?\)|\[.*?\]/g, ' ')   // drop (USA), [!] scene tags
    .replace(/[._\-]+/g, ' ')            // separators -> space
    .replace(/\s{2,}/g, ' ')             // collapse spaces
    .trim()
    .slice(0, 42) || base;
}

/**
 * URL-safe, stable id for a ROM (used as station gameId).
 * @param {string} filename
 * @returns {string}
 */
export function slugify(filename) {
  const base = filename.replace(/\.[^.]+$/, '').toLowerCase();
  const slug = base.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'rom';
}

/**
 * Scans a directory and returns a game catalog from every playable ROM found.
 * Each entry's `romUrl` is a URL-encoded path under `/roms/` that the static
 * file middleware serves at runtime (no rebuild needed when adding ROMs).
 *
 * @param {string} romsDir Absolute path to the ROMs directory.
 * @returns {GameCatalogItem[]}
 */
export function scanRomCatalog(romsDir) {
  /** @type {GameCatalogItem[]} */
  const games = [];
  /** @type {Map<string, number>} */
  const idCounts = new Map();

  /** @type {import('node:fs').Dirent[]} */
  let entries = [];
  try {
    entries = fs.readdirSync(romsDir, { withFileTypes: true });
  } catch {
    return games; // folder missing/unreadable -> empty catalog
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).slice(1).toLowerCase();
    const core = EXTENSION_CORE[ext];
    if (!core) continue;

    const filename = entry.name;

    // Guarantee unique ids when two files slug to the same name.
    const root = slugify(filename);
    const seen = idCounts.get(root) || 0;
    idCounts.set(root, seen + 1);
    const id = seen === 0 ? root : `${root}-${seen + 1}`;

    /** @type {number} */
    let sizeBytes = 0;
    try {
      sizeBytes = fs.statSync(path.join(romsDir, filename)).size;
    } catch {
      // ignore stat errors; size is informational only
    }

    games.push({
      id,
      title: titleFromFilename(filename),
      genre: core.toUpperCase(),
      romUrl: `/roms/${encodeURIComponent(filename)}`,
      core,
      filename,
      sizeBytes,
    });
  }

  // Stable ordering by title so the dropdown is predictable.
  games.sort((a, b) => a.title.localeCompare(b.title, 'id'));
  return games;
}
