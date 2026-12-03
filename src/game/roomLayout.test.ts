import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findNearestInteractableSeat,
  formatBillingTimer,
  getStaticColliders,
  resolvePlayerMovement,
} from './roomLayout';
import type { TvStationData } from './types';

const SAMPLE_STATIONS: TvStationData[] = [
  {
    id: 'tv-1',
    name: 'TV 01',
    gameId: 'tekken3',
    gameTitle: 'Tekken 3',
    romUrl: '/roms/tekken3.chd',
    biosUrl: '/bios/scph5501.bin',
    core: 'psx',
    position: { x: -4.2, y: 0, z: -3.4 },
    rotationY: Math.PI / 2,
    isOn: false,
    billingSeconds: 0,
    totalSessions: 0,
    seats: {
      P1: {
        slot: 'P1',
        occupiedBy: null,
        playerName: null,
        position: { x: -2.55, y: 0, z: -4.02 },
        rotationY: -Math.PI / 2,
      },
      P2: {
        slot: 'P2',
        occupiedBy: null,
        playerName: null,
        position: { x: -2.55, y: 0, z: -2.78 },
        rotationY: -Math.PI / 2,
      },
    },
  },
];

test('resolvePlayerMovement walks freely in aisle and slides along TV cabinet', () => {
  const colliders = getStaticColliders(SAMPLE_STATIONS);
  const freeMove = resolvePlayerMovement({ x: 0, y: 0, z: 2 }, 0, -1, 0.05, colliders);
  assert.equal(freeMove.isMoving, true);
  assert.ok(freeMove.position.z < 2);

  // Pushing directly into TV 1 cabinet from aisle should keep player outside cabinet
  const blocked = resolvePlayerMovement({ x: -3.25, y: 0, z: -3.4 }, -1, 0, 0.05, colliders);
  assert.ok(blocked.position.x >= -3.55);
});

test('findNearestInteractableSeat returns closest P1/P2 seat within range', () => {
  const nearP1 = findNearestInteractableSeat({ x: -2.2, y: 0, z: -4.0 }, SAMPLE_STATIONS);
  assert.ok(nearP1);
  assert.equal(nearP1.stationId, 'tv-1');
  assert.equal(nearP1.slot, 'P1');

  const tooFar = findNearestInteractableSeat({ x: 2.5, y: 0, z: 3.5 }, SAMPLE_STATIONS);
  assert.equal(tooFar, null);
});

test('formatBillingTimer formats seconds cleanly as MM:SS', () => {
  assert.equal(formatBillingTimer(900), '15:00');
  assert.equal(formatBillingTimer(65), '01:05');
  assert.equal(formatBillingTimer(0), '00:00');
});
