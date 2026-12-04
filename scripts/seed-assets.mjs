#!/usr/bin/env node
// Seed runtime assets (EmulatorJS + BIOS + ROMs) into an ASSETS_DIR in one step,
// so a fresh deployment can play real PS1 games immediately.
//
// Usage:
//   node scripts/seed-assets.mjs \
//     --dest /data/assets \
//     --ejs  "/path/to/ejs"          (folder containing data/, or the data/ itself)
//     --bios "/path/to/SCPH-5501.BIN" (copied to <dest>/bios/scph5501.bin)
//     --rom  "/path/to/Game.chd" \
//     --rom  "/path/to/Other.chd"
//
// Defaults: --dest = process.env.ASSETS_DIR || ./public
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = { dest: process.env.ASSETS_DIR || 'public', ejs: '', bios: '', roms: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dest') args.dest = argv[++i];
    else if (a === '--ejs') args.ejs = argv[++i];
    else if (a === '--bios') args.bios = argv[++i];
    else if (a === '--rom') args.roms.push(argv[++i]);
  }
  return args;
}

function log(msg) {
  console.log(`[seed] ${msg}`);
}

function findDataDir(ejsPath) {
  // Accept either the folder that CONTAINS data/, or the data/ folder itself.
  const nested = path.join(ejsPath, 'data');
  if (fs.existsSync(path.join(nested, 'loader.js'))) return nested;
  if (fs.existsSync(path.join(ejsPath, 'loader.js'))) return ejsPath;
  return null;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

const args = parseArgs(process.argv.slice(2));
const dest = path.resolve(args.dest);
fs.mkdirSync(path.join(dest, 'roms'), { recursive: true });
fs.mkdirSync(path.join(dest, 'bios'), { recursive: true });
fs.mkdirSync(path.join(dest, 'emulatorjs'), { recursive: true });
log(`ASSETS_DIR = ${dest}`);

if (args.ejs) {
  const dataDir = findDataDir(path.resolve(args.ejs));
  if (dataDir) {
    copyDir(dataDir, path.join(dest, 'emulatorjs', 'data'));
    log(`EmulatorJS data copied from ${dataDir}`);
  } else {
    log(`! No loader.js under "${args.ejs}" (or its data/) — skipped EmulatorJS`);
  }
}

if (args.bios) {
  const src = path.resolve(args.bios);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(dest, 'bios', 'scph5501.bin')); // lowercase, matches PS1_BIOS_URL
    log(`BIOS copied -> ${path.join(dest, 'bios', 'scph5501.bin')}`);
  } else {
    log(`! BIOS not found: ${src}`);
  }
}

for (const r of args.roms) {
  const src = path.resolve(r);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(dest, 'roms', path.basename(src)));
    log(`ROM copied -> ${path.join(dest, 'roms', path.basename(src))}`);
  } else {
    log(`! ROM not found: ${src}`);
  }
}

log('Done. Restart the server (or click "Muat ulang daftar ROM" in the admin panel).');
