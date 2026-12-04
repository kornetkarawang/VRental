import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BILLING_SECONDS,
  addBillingTime,
  createRentalState,
  joinPlayer,
  leaveSeat,
  removePlayer,
  sitInSeat,
  tickBillingTimers,
  toggleTvPower,
  updatePlayerTransform,
} from './state.js';

test('joinPlayer spawns player in open aisle and removePlayer vacates seat', () => {
  const state = createRentalState();
  assert.equal(state.stations.get('tv-1')?.romUrl, '/roms/tekken3.chd');
  assert.equal(state.stations.get('tv-2')?.romUrl, '/roms/ctr.chd');
  assert.equal(state.stations.get('tv-3')?.romUrl, '/roms/winning_eleven.chd');
  assert.equal(state.stations.get('tv-4')?.romUrl, '/roms/bishibashi.chd');
  assert.equal(state.stations.get('tv-1')?.biosUrl, '/bios/scph5501.bin');
  assert.equal(state.stations.size, 8);
  assert.ok(state.stations.get('tv-8'), 'tv-8 (right wall, front row) should exist');
  assert.equal(state.stations.get('tv-8')?.romUrl, '/roms/bishibashi.chd');

  const p1 = joinPlayer(state, 'sock-1', 'Budi');
  assert.equal(p1.name, 'Budi');
  assert.equal(state.players.size, 1);

  const sitRes = sitInSeat(state, 'sock-1', 'tv-1', 'P1');
  assert.equal(sitRes.ok, true);
  assert.equal(sitRes.turnedOn, true);
  assert.equal(state.stations.get('tv-1')?.isOn, true);
  assert.equal(state.stations.get('tv-1')?.billingSeconds, DEFAULT_BILLING_SECONDS);

  removePlayer(state, 'sock-1');
  assert.equal(state.players.size, 0);
  assert.equal(state.stations.get('tv-1')?.seats.P1.occupiedBy, null);
});

test('seat collision prevents two players from sitting in the same P1 slot', () => {
  const state = createRentalState();
  joinPlayer(state, 'sock-1', 'Andi');
  joinPlayer(state, 'sock-2', 'Rian');

  const first = sitInSeat(state, 'sock-1', 'tv-2', 'P1');
  assert.equal(first.ok, true);

  const conflict = sitInSeat(state, 'sock-2', 'tv-2', 'P1');
  assert.equal(conflict.ok, false);

  const p2Seat = sitInSeat(state, 'sock-2', 'tv-2', 'P2');
  assert.equal(p2Seat.ok, true);
  assert.equal(state.stations.get('tv-2')?.seats.P2.occupiedBy, 'sock-2');

  const left = leaveSeat(state, 'sock-1');
  assert.equal(left.ok, true);
  assert.equal(state.stations.get('tv-2')?.seats.P1.occupiedBy, null);
  assert.equal(state.players.get('sock-1')?.seatedAt, null);
});

test('billing timer counts down and auto-shuts off TV at 0 seconds', () => {
  const state = createRentalState();
  toggleTvPower(state, 'tv-3', true);
  const st = state.stations.get('tv-3');
  assert.ok(st);
  st.billingSeconds = 2;

  let res = tickBillingTimers(state);
  assert.equal(res.expired.length, 0);
  assert.equal(st.billingSeconds, 1);
  assert.equal(st.isOn, true);

  res = tickBillingTimers(state);
  assert.deepEqual(res.expired, ['tv-3']);
  assert.equal(st.billingSeconds, 0);
  assert.equal(st.isOn, false);

  const extended = addBillingTime(state, 'tv-3', 300);
  assert.equal(extended?.isOn, true);
  assert.equal(extended?.billingSeconds, 300);
});

test('updatePlayerTransform clamps coordinates within ruko bounds and ignores seated players', () => {
  const state = createRentalState();
  joinPlayer(state, 'sock-9', 'Dika');
  const moved = updatePlayerTransform(state, 'sock-9', { x: 99, z: -99 }, 1.2, true);
  assert.ok(moved);
  assert.equal(moved.position.x, 7.0);
  assert.equal(moved.position.z, -6.6);

  sitInSeat(state, 'sock-9', 'tv-1', 'P1');
  const blocked = updatePlayerTransform(state, 'sock-9', { x: 0, z: 0 }, 0, true);
  assert.equal(blocked, null);
});
