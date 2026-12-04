import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCoreFromFilename } from './EmulatorManager.js';
import {
  EJS_KEY_BINDINGS,
  PS1Machine,
  PS1_BIOS_URL,
  STATION_CARTRIDGES,
  buildEmulatorJsDefaultControls,
} from './PS1Machine.js';
import { createEmptyGamepad } from '../game/types';

test('buildEmulatorJsDefaultControls includes all 4 player slots (prevents setupKeys crash)', () => {
  const controls = buildEmulatorJsDefaultControls();
  // EmulatorJS 4.2.3 iterates players 0..3; missing slots throw "reading '0' of undefined".
  assert.deepEqual(Object.keys(controls).map(Number).sort(), [0, 1, 2, 3]);
  assert.ok(controls[0] && controls[1] && controls[2] && controls[3]);
  assert.deepEqual(controls[2], {});
  assert.deepEqual(controls[3], {});
});

test('detectCoreFromFilename maps .chd/.bin/.iso/.gba/.nes/.sfc to proper EmulatorJS cores', () => {
  assert.equal(detectCoreFromFilename('tekken3.chd'), 'psx');
  assert.equal(detectCoreFromFilename('Winning_Eleven_2002.bin'), 'psx');
  assert.equal(detectCoreFromFilename('CTR_Nitro.ISO'), 'psx');
  assert.equal(detectCoreFromFilename('Pokemon_Emerald.gba'), 'gba');
  assert.equal(detectCoreFromFilename('Super_Mario_World.sfc'), 'snes');
  assert.equal(detectCoreFromFilename('Contra.nes'), 'nes');
});

test('PS1Machine configures 4 default TV CHD cartridges and /bios/scph5501.bin BIOS', () => {
  assert.equal(STATION_CARTRIDGES['tv-1'].romUrl, '/roms/tekken3.chd');
  assert.equal(STATION_CARTRIDGES['tv-2'].romUrl, '/roms/ctr.chd');
  assert.equal(STATION_CARTRIDGES['tv-3'].romUrl, '/roms/winning_eleven.chd');
  assert.equal(STATION_CARTRIDGES['tv-4'].romUrl, '/roms/bishibashi.chd');
  assert.equal(PS1_BIOS_URL, '/bios/scph5501.bin');

  const tv2 = new PS1Machine('tv-2');
  assert.equal(tv2.core, 'psx');
  assert.equal(tv2.romUrl, '/roms/ctr.chd');
  assert.equal(tv2.biosUrl, '/bios/scph5501.bin');
});

test('PS1Machine.halt() fully resets boot state (prevents zombie emulator instances)', () => {
  const machine = new PS1Machine('tv-3');
  machine.usingLiveEjs = true;
  machine.isBooted = true;
  machine.bootStage = 'running';
  machine.halt();
  assert.equal(machine.isBooted, false);
  assert.equal(machine.bootStage, 'idle');
  assert.equal(machine.usingLiveEjs, false);
});

test('PS1Machine boots cleanly and dispatches EmulatorJS keyboard events for Player 1 & Player 2', async () => {
  const machine = new PS1Machine('tv-1');
  await machine.boot();
  assert.equal(machine.isBooted, true);
  assert.equal(machine.bootStage, 'bios');

  machine.step(2.0);
  assert.equal(machine.bootStage, 'running');

  const controls = buildEmulatorJsDefaultControls();
  assert.equal(controls[0][0].value, 'x'); // P1 Cross
  assert.equal(controls[1][0].value, 'u'); // P2 Cross

  const p1Pad = { ...createEmptyGamepad(), cross: true, up: true, l2: true };
  const p1Events = machine.syncPadToEmulatorKeys('P1', p1Pad);
  assert.deepEqual(
    p1Events.map((e) => [e.button, e.type, e.code]),
    [
      ['cross', 'keydown', EJS_KEY_BINDINGS.P1.cross.code],
      ['up', 'keydown', EJS_KEY_BINDINGS.P1.up.code],
      ['l2', 'keydown', EJS_KEY_BINDINGS.P1.l2.code],
    ],
  );

  const p2Pad = { ...createEmptyGamepad(), circle: true, start: true };
  const p2Events = machine.syncPadToEmulatorKeys('P2', p2Pad);
  assert.deepEqual(
    p2Events.map((e) => [e.button, e.type, e.code]),
    [
      ['start', 'keydown', EJS_KEY_BINDINGS.P2.start.code],
      ['circle', 'keydown', EJS_KEY_BINDINGS.P2.circle.code],
    ],
  );

  // Release P1 cross -> dispatches keyup only for changed button
  const releaseEvents = machine.syncPadToEmulatorKeys('P1', { ...p1Pad, cross: false });
  assert.deepEqual(
    releaseEvents.map((e) => [e.button, e.type, e.code]),
    [['cross', 'keyup', EJS_KEY_BINDINGS.P1.cross.code]],
  );
});
