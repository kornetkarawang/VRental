export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type SeatSlot = 'P1' | 'P2';

export interface SeatData {
  slot: SeatSlot;
  occupiedBy: string | null;
  playerName: string | null;
  position: Vec3;
  rotationY: number;
}

export interface TvStationData {
  id: string;
  name: string;
  gameId: string;
  gameTitle: string;
  romUrl: string;
  biosUrl: string;
  core: string;
  position: Vec3;
  rotationY: number;
  isOn: boolean;
  billingSeconds: number;
  totalSessions: number;
  seats: {
    P1: SeatData;
    P2: SeatData;
  };
}

export interface PlayerData {
  id: string;
  name: string;
  color: string;
  position: Vec3;
  rotationY: number;
  isMoving: boolean;
  seatedAt: {
    stationId: string;
    slot: SeatSlot;
  } | null;
}

export interface GameCatalogItem {
  id: string;
  title: string;
  genre: string;
  romUrl: string;
  /** EmulatorJS core (psx, gba, snes, ...). Defaults to 'psx' for built-in catalog. */
  core?: string;
  /** Original ROM filename on the server (present for folder-scanned ROMs). */
  filename?: string;
  /** ROM size in bytes (informational). */
  sizeBytes?: number;
}

export interface GamepadState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  cross: boolean;
  circle: boolean;
  square: boolean;
  triangle: boolean;
  l1: boolean;
  l2: boolean;
  r1: boolean;
  r2: boolean;
  start: boolean;
  select: boolean;
}

export function createEmptyGamepad(): GamepadState {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    cross: false,
    circle: false,
    square: false,
    triangle: false,
    l1: false,
    l2: false,
    r1: false,
    r2: false,
    start: false,
    select: false,
  };
}

export type ShellState = 'title' | 'playing' | 'paused';

export interface NearestSeatPrompt {
  stationId: string;
  stationName: string;
  gameTitle: string;
  slot: SeatSlot;
  occupiedBy: string | null;
  distance: number;
}
