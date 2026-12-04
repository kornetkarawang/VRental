// @ts-check

export const DEFAULT_BILLING_SECONDS = 15 * 60; // 15 minutes per session
export const PS1_BIOS_URL = '/bios/scph5501.bin';

/** @type {import('../src/game/types').GameCatalogItem[]} */
export const GAME_CATALOG = [
  { id: 'tekken3', title: 'Tekken 3', genre: 'Fighting', romUrl: '/roms/tekken3.chd', core: 'psx' },
  { id: 'ctr', title: 'Crash Team Racing', genre: 'Racing', romUrl: '/roms/ctr.chd', core: 'psx' },
  { id: 'winning_eleven', title: 'Winning Eleven', genre: 'Sports', romUrl: '/roms/winning_eleven.chd', core: 'psx' },
  { id: 'bishibashi', title: 'Bishi Bashi Special', genre: 'Party', romUrl: '/roms/bishibashi.chd', core: 'psx' },
];

// ---- Ruko layout geometry (single source of truth, mirrored in roomLayout.ts) ----
// Two rows of TV stations along the LEFT (-X) and RIGHT (+X) walls, facing the
// central aisle. Extend ROWS_Z / add rows to grow the shop; positions, seats and
// colliders are all derived, so nothing else needs hand-editing.
export const SIDE_X = 5.2;
export const ROWS_Z = [-4.2, -1.4, 1.4, 4.2];

/**
 * Create initial authoritative state for the RentalPS Virtual room.
 */
export function createRentalState() {
  /** @type {any[]} */
  const stations = [];
  let n = 0;
  /** @param {number} x */
  const pushRow = (x) => {
    for (const z of ROWS_Z) {
      n += 1;
      const game = GAME_CATALOG[(n - 1) % GAME_CATALOG.length];
      const label = `TV ${String(n).padStart(2, '0')}`;
      stations.push(createStation(`tv-${n}`, label, game.id, x, z, 0));
    }
  };
  pushRow(-SIDE_X); // left wall, faces +X
  pushRow(SIDE_X);  // right wall, faces -X

  return {
    players: new Map(),
    stations: new Map(stations.map((s) => [s.id, s])),
    /** @type {import('../src/game/types').GameCatalogItem[]} */
    games: [...GAME_CATALOG],
  };
}

/**
 * Replaces the available game catalog with a freshly scanned list (from the ROMs
 * folder). Any station whose current game is no longer available is re-pointed to
 * an available ROM so its TV always has a valid cartridge. When the list is empty
 * (no ROMs installed yet) stations keep their built-in simulation defaults.
 *
 * @param {ReturnType<typeof createRentalState>} state
 * @param {import('../src/game/types').GameCatalogItem[]} games
 */
export function setGameCatalog(state, games) {
  const list = Array.isArray(games) ? games : [];
  state.games = list;

  if (list.length > 0) {
    const validIds = new Set(list.map((g) => g.id));
    let i = 0;
    for (const station of state.stations.values()) {
      if (!validIds.has(station.gameId)) {
        const game = list[i % list.length];
        station.gameId = game.id;
        station.gameTitle = game.title;
        station.romUrl = game.romUrl;
        station.core = game.core || 'psx';
      }
      i += 1;
    }
  }

  return state.games;
}

/**
 * @param {string} id
 * @param {string} name
 * @param {string} gameId
 * @param {number} x
 * @param {number} z
 * @param {number} rotationY
 */
function createStation(id, name, gameId, x, z, rotationY) {
  // Forward direction that the TV screen faces
  const dirX = Math.sin(rotationY);
  const dirZ = Math.cos(rotationY);
  // Right vector perpendicular to forward
  const rightX = Math.cos(rotationY);
  const rightZ = -Math.sin(rotationY);

  // If rotationY === 0, TV faces +Z (towards center aisle). If Math.PI, TV faces -Z?
  // Wait: left wall is x = -4.2, facing +X (rotationY = Math.PI / 2).
  // Let's keep explicit seat world offsets based on rotationY!
  // For rotationY = 0 (TV at back facing +Z): P1 at (-0.65, +1.55), P2 at (+0.65, +1.55)
  // Actually let's place TVs along the left & right walls facing the central aisle!
  // Left wall TVs face +X (rotationY = Math.PI / 2):
  //   sin(PI/2) = 1, cos(PI/2) = 0 -> forward = (+1, 0), right = (0, -1)
  // Right wall TVs face -X (rotationY = -Math.PI / 2):
  //   sin(-PI/2) = -1, cos(-PI/2) = 0 -> forward = (-1, 0), right = (0, +1)
  const effectiveRot = x < 0 ? Math.PI / 2 : -Math.PI / 2;
  const fX = Math.sin(effectiveRot);
  const fZ = Math.cos(effectiveRot);
  const rX = Math.cos(effectiveRot);
  const rZ = -Math.sin(effectiveRot);

  const seatDist = 1.65;
  const seatSpread = 0.62;
  const faceTvRot = effectiveRot + Math.PI;

  const gameMeta = GAME_CATALOG.find((g) => g.id === gameId) || GAME_CATALOG[0];

  return {
    id,
    name,
    gameId: gameMeta.id,
    gameTitle: gameMeta.title,
    romUrl: gameMeta.romUrl,
    biosUrl: PS1_BIOS_URL,
    core: /** @type {string} */ ('psx'),
    position: { x, y: 0, z },
    rotationY: effectiveRot,
    isOn: false,
    billingSeconds: 0,
    totalSessions: 0,
    seats: {
      P1: {
        slot: 'P1',
        occupiedBy: /** @type {string | null} */ (null),
        playerName: /** @type {string | null} */ (null),
        position: {
          x: Number((x + fX * seatDist - rX * seatSpread).toFixed(3)),
          y: 0,
          z: Number((z + fZ * seatDist - rZ * seatSpread).toFixed(3)),
        },
        rotationY: faceTvRot,
      },
      P2: {
        slot: 'P2',
        occupiedBy: /** @type {string | null} */ (null),
        playerName: /** @type {string | null} */ (null),
        position: {
          x: Number((x + fX * seatDist + rX * seatSpread).toFixed(3)),
          y: 0,
          z: Number((z + fZ * seatDist + rZ * seatSpread).toFixed(3)),
        },
        rotationY: faceTvRot,
      },
    },
  };
}

const AVATAR_COLORS = [
  '#2563EB',
  '#DC2626',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#DB2777',
];

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} id
 * @param {string} rawName
 */
export function joinPlayer(state, id, rawName) {
  const cleanName = String(rawName || 'Pemain')
    .trim()
    .slice(0, 18) || 'Pemain';

  const idx = state.players.size;
  // Spawn along the central open aisle facing the TV stations
  const spawnX = ((idx % 3) - 1) * 0.7;
  const spawnZ = 3.2 - Math.floor(idx / 3) * 0.8;

  const player = {
    id,
    name: cleanName,
    color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
    position: { x: spawnX, y: 0, z: spawnZ },
    rotationY: Math.PI,
    isMoving: false,
    seatedAt: /** @type {{ stationId: string, slot: 'P1' | 'P2' } | null} */ (null),
  };

  state.players.set(id, player);
  return player;
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} playerId
 */
export function removePlayer(state, playerId) {
  const player = state.players.get(playerId);
  if (!player) return null;

  if (player.seatedAt) {
    leaveSeat(state, playerId);
  }
  state.players.delete(playerId);
  return player;
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} playerId
 * @param {{ x: number, y?: number, z: number }} position
 * @param {number} rotationY
 * @param {boolean} isMoving
 */
export function updatePlayerTransform(state, playerId, position, rotationY, isMoving) {
  const player = state.players.get(playerId);
  if (!player || player.seatedAt) return null;

  const clampedX = Math.max(-7.0, Math.min(7.0, Number(position.x) || 0));
  const clampedZ = Math.max(-6.6, Math.min(6.6, Number(position.z) || 0));

  player.position = {
    x: Number(clampedX.toFixed(3)),
    y: 0,
    z: Number(clampedZ.toFixed(3)),
  };
  player.rotationY = Number(rotationY) || 0;
  player.isMoving = Boolean(isMoving);
  return player;
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} playerId
 * @param {string} stationId
 * @param {'P1' | 'P2'} slot
 */
export function sitInSeat(state, playerId, stationId, slot) {
  const player = state.players.get(playerId);
  const station = state.stations.get(stationId);
  if (!player || !station) {
    return { ok: false, reason: 'Station or player not found' };
  }
  if (slot !== 'P1' && slot !== 'P2') {
    return { ok: false, reason: 'Invalid seat slot' };
  }

  const targetSeat = station.seats[slot];
  if (targetSeat.occupiedBy && targetSeat.occupiedBy !== playerId) {
    return { ok: false, reason: 'Kursi sudah terisi pemain lain' };
  }

  // If already seated elsewhere, vacate first
  if (player.seatedAt) {
    leaveSeat(state, playerId);
  }

  targetSeat.occupiedBy = playerId;
  targetSeat.playerName = player.name;

  player.seatedAt = { stationId, slot };
  player.position = { ...targetSeat.position };
  player.rotationY = targetSeat.rotationY;
  player.isMoving = false;

  // Automatically turn ON TV and start 15-minute billing timer if it was off
  let turnedOn = false;
  if (!station.isOn) {
    station.isOn = true;
    station.billingSeconds = DEFAULT_BILLING_SECONDS;
    station.totalSessions += 1;
    turnedOn = true;
  } else if (station.billingSeconds <= 0) {
    station.billingSeconds = DEFAULT_BILLING_SECONDS;
  }

  return {
    ok: true,
    turnedOn,
    station: serializeStation(station),
    player,
  };
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} playerId
 */
export function leaveSeat(state, playerId) {
  const player = state.players.get(playerId);
  if (!player || !player.seatedAt) {
    return { ok: false };
  }

  const { stationId, slot } = player.seatedAt;
  const station = state.stations.get(stationId);
  if (station) {
    const seat = slot === 'P1' ? station.seats.P1 : station.seats.P2;
    if (seat.occupiedBy === playerId) {
      seat.occupiedBy = null;
      seat.playerName = null;

      // Step player slightly back toward the aisle behind the chair
      const backOffset = station.position.x < 0 ? 0.9 : -0.9;
      player.position = {
        x: Number((seat.position.x + backOffset).toFixed(3)),
        y: 0,
        z: seat.position.z,
      };
    }
  }

  player.seatedAt = null;
  player.isMoving = false;

  return {
    ok: true,
    stationId,
    slot,
    station: station ? serializeStation(station) : null,
    player,
  };
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} stationId
 * @param {boolean} [forceState]
 */
export function toggleTvPower(state, stationId, forceState) {
  const station = state.stations.get(stationId);
  if (!station) return null;

  const nextState = typeof forceState === 'boolean' ? forceState : !station.isOn;
  station.isOn = nextState;

  if (nextState && station.billingSeconds <= 0) {
    station.billingSeconds = DEFAULT_BILLING_SECONDS;
    station.totalSessions += 1;
  }
  if (!nextState) {
    station.billingSeconds = 0;
  }

  return serializeStation(station);
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} stationId
 * @param {number} [secondsToAdd]
 */
export function addBillingTime(state, stationId, secondsToAdd = DEFAULT_BILLING_SECONDS) {
  const station = state.stations.get(stationId);
  if (!station) return null;

  station.isOn = true;
  station.billingSeconds = Math.min(3600 * 3, station.billingSeconds + secondsToAdd);
  return serializeStation(station);
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 * @param {string} stationId
 * @param {string} gameId
 */
export function selectStationGame(state, stationId, gameId) {
  const station = state.stations.get(stationId);
  const catalog = state.games && state.games.length > 0 ? state.games : GAME_CATALOG;
  const game = catalog.find((g) => g.id === gameId);
  if (!station || !game) return null;

  station.gameId = game.id;
  station.gameTitle = game.title;
  station.romUrl = game.romUrl;
  station.core = game.core || 'psx';
  return serializeStation(station);
}

/**
 * Decrement billing timers by 1 second for all powered-on TV stations.
 * Returns list of stations whose timer just expired (reached 0).
 * @param {ReturnType<typeof createRentalState>} state
 */
export function tickBillingTimers(state) {
  const updated = [];
  const expired = [];

  for (const station of state.stations.values()) {
    if (!station.isOn) continue;

    if (station.billingSeconds > 0) {
      station.billingSeconds -= 1;
      updated.push({
        id: station.id,
        billingSeconds: station.billingSeconds,
        isOn: station.isOn,
      });

      if (station.billingSeconds === 0) {
        station.isOn = false;
        expired.push(station.id);
      }
    } else {
      station.isOn = false;
      expired.push(station.id);
    }
  }

  return { updated, expired };
}

/**
 * @param {any} station
 */
export function serializeStation(station) {
  return {
    id: station.id,
    name: station.name,
    gameId: station.gameId,
    gameTitle: station.gameTitle,
    romUrl: station.romUrl,
    biosUrl: station.biosUrl,
    core: station.core || 'psx',
    position: station.position,
    rotationY: station.rotationY,
    isOn: station.isOn,
    billingSeconds: station.billingSeconds,
    totalSessions: station.totalSessions,
    seats: {
      P1: { ...station.seats.P1 },
      P2: { ...station.seats.P2 },
    },
  };
}

/**
 * @param {ReturnType<typeof createRentalState>} state
 */
export function getPublicSnapshot(state) {
  return {
    players: Array.from(state.players.values()),
    stations: Array.from(state.stations.values()).map(serializeStation),
    games: state.games && state.games.length > 0 ? state.games : GAME_CATALOG,
  };
}
