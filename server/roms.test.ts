import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanRomCatalog, titleFromFilename, EXTENSION_CORE } from './roms.js';
import { createRentalState, setGameCatalog, selectStationGame } from './state.js';

function makeTempRoms(files: string[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrental-roms-'));
  for (const f of files) fs.writeFileSync(path.join(dir, f), 'x');
  return dir;
}

test('scanRomCatalog builds a core-tagged catalog and ignores unknown files', () => {
  const dir = makeTempRoms([
    'Tekken 3 (USA).chd',
    'Pokemon_Emerald.gba',
    'Super_Mario.sfc',
    'readme.txt',
    'notes.txt',
  ]);

  const games = scanRomCatalog(dir);
  assert.equal(games.length, 3, 'only playable ROMs are listed');
  assert.ok(!games.some((g) => g.id === 'readme'));

  const tekken = games.find((g) => g.filename === 'Tekken 3 (USA).chd');
  assert.ok(tekken);
  assert.equal(tekken.core, 'psx');
  assert.equal(tekken.romUrl, `/roms/${encodeURIComponent('Tekken 3 (USA).chd')}`);
  assert.ok(tekken.title.includes('Tekken'));

  const gba = games.find((g) => g.filename === 'Pokemon_Emerald.gba');
  assert.equal(gba?.core, 'gba');
  assert.equal(EXTENSION_CORE.gba, 'gba');
});

test('scanRomCatalog returns empty for missing folder and keeps ids unique', () => {
  assert.deepEqual(scanRomCatalog(path.join(os.tmpdir(), 'does-not-exist-xyz')), []);

  const dir = makeTempRoms(['Game (USA).chd', 'Game (EUR).chd']);
  const games = scanRomCatalog(dir);
  assert.equal(games.length, 2);
  assert.notEqual(games[0].id, games[1].id, 'same slug gets a unique id');
});

test('titleFromFilename strips scene tags and separators', () => {
  assert.equal(titleFromFilename('Crash_Team_Racing_(USA)_[!]'), 'Crash Team Racing');
});

test('setGameCatalog re-points stations to real ROMs and selectStationGame applies core', () => {
  const state = createRentalState();
  const dir = makeTempRoms(['Final_Fantasy_7.chd', 'Wipeout_XL.chd', 'Castlevania.sfc']);
  const games = scanRomCatalog(dir);

  setGameCatalog(state, games);
  assert.equal(state.games.length, 3);

  // Every station now references a valid catalog id
  const ids = new Set(games.map((g) => g.id));
  for (const st of state.stations.values()) {
    assert.ok(ids.has(st.gameId), `station ${st.id} points to a real ROM`);
  }

  // Selecting a SNES game updates romUrl + core
  const snes = games.find((g) => g.core === 'snes');
  assert.ok(snes, 'a snes ROM was scanned');
  const updated = selectStationGame(state, 'tv-1', snes.id);
  assert.ok(updated, 'selectStationGame returned a station');
  assert.equal(updated.gameId, snes.id);
  assert.equal(updated.core, 'snes');
  assert.equal(updated.romUrl, snes.romUrl);
});
