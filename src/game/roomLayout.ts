import type { NearestSeatPrompt, SeatSlot, TvStationData, Vec3 } from './types';

export interface AabbCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const ROOM_BOUNDS = {
  minX: -7.0,
  maxX: 7.0,
  minZ: -6.6,
  maxZ: 6.6,
};

export const PLAYER_RADIUS = 0.34;
export const PLAYER_SPEED = 3.4;

/**
 * Static colliders for the Kasir counter, snack rack, and TV racks.
 * Leaves a wide central open aisle (> 3.2m wide) so players spawn and walk freely.
 */
export function getStaticColliders(stations: TvStationData[]): AabbCollider[] {
  const colliders: AabbCollider[] = [
    // Kasir / Billing counter at back-center
    { id: 'kasir-counter', minX: -1.7, maxX: 1.7, minZ: -6.4, maxZ: -4.9 },
    // Snack display rack in the front-right corner (clear of the side TV rows)
    { id: 'snack-rack', minX: 5.7, maxX: 7.0, minZ: 5.0, maxZ: 6.5 },
    // Waiting bench in the front-left corner
    { id: 'waiting-bench', minX: -7.0, maxX: -5.7, minZ: 5.0, maxZ: 6.5 },
  ];

  for (const st of stations) {
    // TV cabinet footprint
    colliders.push({
      id: `tv-cab-${st.id}`,
      minX: st.position.x - 0.65,
      maxX: st.position.x + 0.65,
      minZ: st.position.z - 0.72,
      maxZ: st.position.z + 0.72,
    });
  }

  return colliders;
}

/**
 * Resolve circle-vs-AABB sliding movement inside the Ruko room.
 */
export function resolvePlayerMovement(
  current: Vec3,
  moveX: number,
  moveZ: number,
  dt: number,
  colliders: AabbCollider[],
): { position: Vec3; rotationY: number | null; isMoving: boolean } {
  const len = Math.hypot(moveX, moveZ);
  if (len < 0.001) {
    return {
      position: { ...current },
      rotationY: null,
      isMoving: false,
    };
  }

  const nx = moveX / len;
  const nz = moveZ / len;
  const step = PLAYER_SPEED * Math.min(dt, 0.05);

  let nextX = current.x + nx * step;
  let nextZ = current.z + nz * step;

  // Clamp to interior walls
  nextX = Math.max(ROOM_BOUNDS.minX + PLAYER_RADIUS, Math.min(ROOM_BOUNDS.maxX - PLAYER_RADIUS, nextX));
  nextZ = Math.max(ROOM_BOUNDS.minZ + PLAYER_RADIUS, Math.min(ROOM_BOUNDS.maxZ - PLAYER_RADIUS, nextZ));

  // Push out from static AABB colliders
  for (const box of colliders) {
    const closestX = Math.max(box.minX, Math.min(nextX, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(nextZ, box.maxZ));
    const dx = nextX - closestX;
    const dz = nextZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const overlap = PLAYER_RADIUS - dist;
        nextX += (dx / dist) * overlap;
        nextZ += (dz / dist) * overlap;
      } else {
        // Inside box center fallback: push toward nearest edge
        const dLeft = Math.abs(nextX - box.minX);
        const dRight = Math.abs(box.maxX - nextX);
        const dTop = Math.abs(nextZ - box.minZ);
        const dBottom = Math.abs(box.maxZ - nextZ);
        const minEdge = Math.min(dLeft, dRight, dTop, dBottom);
        if (minEdge === dLeft) nextX = box.minX - PLAYER_RADIUS;
        else if (minEdge === dRight) nextX = box.maxX + PLAYER_RADIUS;
        else if (minEdge === dTop) nextZ = box.minZ - PLAYER_RADIUS;
        else nextZ = box.maxZ + PLAYER_RADIUS;
      }
    }
  }

  return {
    position: { x: nextX, y: 0, z: nextZ },
    rotationY: Math.atan2(nx, nz),
    isMoving: true,
  };
}

/**
 * Find closest interactable seat within reach (<= 1.6m).
 */
export function findNearestInteractableSeat(
  playerPos: Vec3,
  stations: TvStationData[],
  maxDistance = 1.65,
): NearestSeatPrompt | null {
  let best: NearestSeatPrompt | null = null;

  for (const st of stations) {
    const slots: SeatSlot[] = ['P1', 'P2'];
    for (const slot of slots) {
      const seat = st.seats[slot];
      const dist = Math.hypot(playerPos.x - seat.position.x, playerPos.z - seat.position.z);
      if (dist <= maxDistance && (!best || dist < best.distance)) {
        best = {
          stationId: st.id,
          stationName: st.name,
          gameTitle: st.gameTitle,
          slot,
          occupiedBy: seat.occupiedBy,
          distance: dist,
        };
      }
    }
  }

  return best;
}

/**
 * Format billing countdown seconds into MM:SS.
 */
export function formatBillingTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
