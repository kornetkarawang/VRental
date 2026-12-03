// @ts-check
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  addBillingTime,
  createRentalState,
  getPublicSnapshot,
  joinPlayer,
  leaveSeat,
  removePlayer,
  selectStationGame,
  serializeStation,
  sitInSeat,
  tickBillingTimers,
  toggleTvPower,
  updatePlayerTransform,
} from './state.js';

/**
 * Attaches Express API routes, Socket.io multiplayer handlers,
 * WebRTC signaling, and the 1-second TV Billing Timer to an HTTP server.
 *
 * @param {{ httpServer: http.Server, app: express.Express, corsOrigin?: string | string[] }} options
 */
export function createRentalServer({ httpServer, app, corsOrigin = '*' }) {
  const state = createRentalState();

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // REST Health & Station Snapshot endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      playersOnline: state.players.size,
      activeStations: Array.from(state.stations.values()).filter((s) => s.isOn).length,
      uptime: Math.round(process.uptime()),
    });
  });

  app.get('/api/stations', (_req, res) => {
    res.json(getPublicSnapshot(state));
  });

  // Safe check for VPS-hosted PS1 BIOS, CHD cartridges, and self-hosted EmulatorJS files (prevents client 404 noise)
  app.get('/api/ps1-assets', (_req, res) => {
    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    /** @param {string} relUrl */
    const resolveAsset = (relUrl) => {
      const cleanRel = String(relUrl || '').replace(/^\/+/, '');
      const candidates = [
        path.join(projectRoot, 'public', cleanRel),
        path.join(projectRoot, 'dist', cleanRel),
      ];
      return candidates.some((p) => fs.existsSync(p));
    };

    /** @type {Record<string, boolean>} */
    const roms = {};
    for (const st of state.stations.values()) {
      roms[st.romUrl] = resolveAsset(st.romUrl);
    }

    res.json({
      biosAvailable: resolveAsset('/bios/scph5501.bin'),
      emulatorJsAvailable: resolveAsset('/emulatorjs/data/loader.js'),
      roms,
    });
  });

  // 1-second authoritative Billing Timer loop
  const billingInterval = setInterval(() => {
    const { updated, expired } = tickBillingTimers(state);
    if (updated.length > 0) {
      io.emit('billing:tick', { updates: updated, expired });
    }
    for (const stationId of expired) {
      const station = state.stations.get(stationId);
      if (station) {
        io.emit('tv:updated', {
          station: serializeStation(station),
          reason: 'billing-expired',
        });
      }
    }
  }, 1000);

  io.on('connection', (socket) => {
    // Immediately send current room snapshot so lobby preview is live
    socket.emit('room:init', {
      selfId: socket.id,
      ...getPublicSnapshot(state),
    });

    socket.on('player:join', ({ name } = {}) => {
      const player = joinPlayer(state, socket.id, name);
      socket.emit('room:joined', {
        selfId: socket.id,
        player,
        ...getPublicSnapshot(state),
      });
      socket.broadcast.emit('player:joined', { player });
    });

    socket.on('player:move', (payload = {}) => {
      const { position, rotationY, isMoving } = payload;
      if (!position) return;
      const updated = updatePlayerTransform(state, socket.id, position, rotationY, isMoving);
      if (!updated) return;

      socket.broadcast.emit('player:moved', {
        id: socket.id,
        position: updated.position,
        rotationY: updated.rotationY,
        isMoving: updated.isMoving,
      });
    });

    socket.on('seat:sit', ({ stationId, slot } = {}) => {
      const result = sitInSeat(state, socket.id, stationId, slot);
      if (!result.ok || !result.station) {
        socket.emit('seat:error', { message: result.reason });
        return;
      }

      // Join station room for targeted WebRTC signaling & CRT sync
      socket.join(`station:${stationId}`);

      io.emit('tv:updated', {
        station: result.station,
        reason: result.turnedOn ? 'tv-turned-on' : 'seat-occupied',
      });
      io.emit('player:seated', {
        playerId: socket.id,
        stationId,
        slot,
        position: result.player.position,
        rotationY: result.player.rotationY,
      });

      // Notify P1 & P2 if both seats are now occupied to initiate WebRTC P2P
      const p1Id = result.station.seats.P1.occupiedBy;
      const p2Id = result.station.seats.P2.occupiedBy;
      if (p1Id && p2Id) {
        io.to(p1Id).emit('webrtc:session-ready', {
          stationId,
          role: 'host',
          peerId: p2Id,
        });
        io.to(p2Id).emit('webrtc:session-ready', {
          stationId,
          role: 'client',
          peerId: p1Id,
        });
      }
    });

    socket.on('seat:leave', () => {
      const result = leaveSeat(state, socket.id);
      if (!result.ok) return;

      if (result.stationId) {
        socket.leave(`station:${result.stationId}`);
      }

      if (result.station) {
        io.emit('tv:updated', {
          station: result.station,
          reason: 'seat-vacated',
        });
      }
      io.emit('player:stood', {
        playerId: socket.id,
        stationId: result.stationId,
        slot: result.slot,
        position: result.player.position,
      });
    });

    socket.on('tv:toggle', ({ stationId, isOn } = {}) => {
      const station = toggleTvPower(state, stationId, isOn);
      if (!station) return;
      io.emit('tv:updated', {
        station,
        reason: station.isOn ? 'tv-turned-on' : 'tv-turned-off',
      });
    });

    socket.on('tv:addTime', ({ stationId, seconds } = {}) => {
      const station = addBillingTime(state, stationId, seconds || 15 * 60);
      if (!station) return;
      io.emit('tv:updated', {
        station,
        reason: 'billing-extended',
      });
    });

    socket.on('tv:selectGame', ({ stationId, gameId } = {}) => {
      const station = selectStationGame(state, stationId, gameId);
      if (!station) return;
      io.emit('tv:updated', {
        station,
        reason: 'game-changed',
      });
    });

    // Low-latency P2 gamepad input fallback via Socket.io (complements WebRTC DataChannel)
    socket.on('input:p2-gamepad', ({ stationId, gamepad } = {}) => {
      const station = state.stations.get(stationId);
      if (!station) return;
      const p1Id = station.seats.P1.occupiedBy;
      if (p1Id && p1Id !== socket.id) {
        io.to(p1Id).emit('input:p2-gamepad', {
          stationId,
          fromId: socket.id,
          gamepad,
        });
      }
    });

    // Live CRT game state broadcast from P1 Host to P2 & spectators in the room
    socket.on('tv:game-state', ({ stationId, gameState } = {}) => {
      const station = state.stations.get(stationId);
      if (!station || station.seats.P1.occupiedBy !== socket.id) return;
      socket.broadcast.emit('tv:game-state', { stationId, gameState });
    });

    // WebRTC Signaling Relay (Offer / Answer / ICE Candidate)
    socket.on('webrtc:offer', ({ targetId, stationId, sdp } = {}) => {
      if (!targetId || !sdp) return;
      io.to(targetId).emit('webrtc:offer', {
        fromId: socket.id,
        stationId,
        sdp,
      });
    });

    socket.on('webrtc:answer', ({ targetId, stationId, sdp } = {}) => {
      if (!targetId || !sdp) return;
      io.to(targetId).emit('webrtc:answer', {
        fromId: socket.id,
        stationId,
        sdp,
      });
    });

    socket.on('webrtc:ice-candidate', ({ targetId, stationId, candidate } = {}) => {
      if (!targetId || !candidate) return;
      io.to(targetId).emit('webrtc:ice-candidate', {
        fromId: socket.id,
        stationId,
        candidate,
      });
    });

    socket.on('webrtc:request-stream', ({ stationId } = {}) => {
      const station = state.stations.get(stationId);
      const p1Id = station?.seats.P1.occupiedBy;
      if (p1Id && p1Id !== socket.id) {
        io.to(p1Id).emit('webrtc:request-stream', {
          spectatorId: socket.id,
          stationId,
        });
      }
    });

    socket.on('disconnect', () => {
      const player = state.players.get(socket.id);
      const prevSeat = player?.seatedAt;
      removePlayer(state, socket.id);

      if (prevSeat) {
        const station = state.stations.get(prevSeat.stationId);
        if (station) {
          io.emit('tv:updated', {
            station: serializeStation(station),
            reason: 'player-disconnected',
          });
        }
      }

      socket.broadcast.emit('player:left', { id: socket.id });
    });
  });

  return {
    io,
    state,
    destroy: () => clearInterval(billingInterval),
  };
}

// Standalone execution entry point for Ubuntu VPS (`node server/index.js` or PM2)
const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT || 3001);
  const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

  app.use(express.json());
  createRentalServer({ httpServer, app, corsOrigin: CLIENT_ORIGIN });

  // Serve built client static files if present
  const clientDistPath = path.resolve(__dirname, '../dist');
  app.use(express.static(clientDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[RentalPS Virtual] Server listening on http://0.0.0.0:${PORT}`);
  });
}
