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
  GAME_CATALOG,
  getPublicSnapshot,
  joinPlayer,
  leaveSeat,
  removePlayer,
  selectStationGame,
  serializeStation,
  setGameCatalog,
  sitInSeat,
  tickBillingTimers,
  toggleTvPower,
  updatePlayerTransform,
} from './state.js';
import { scanRomCatalog } from './roms.js';
import { buildIceServers } from './turn.js';
import { isUploadEnabled, streamToFile, sanitizeRomFilename, verifyAdminToken, BIOS_FILENAME, isAllowedBiosName } from './admin.js';

/**
 * Attaches Express API routes, Socket.io multiplayer handlers,
 * WebRTC signaling, and the 1-second TV Billing Timer to an HTTP server.
 *
 * @param {{ httpServer: http.Server, app: express.Express, corsOrigin?: string | string[] }} options
 */
export function createRentalServer({ httpServer, app, corsOrigin = '*' }) {
  const state = createRentalState();

  // Cross-origin isolation -> SharedArrayBuffer -> EmulatorJS WASM threads.
  // This is the single biggest PS1 emulation speedup ("game within a game" runs
  // many times faster multi-threaded). `credentialless` keeps cross-origin
  // resources (Google Fonts) loadable; browsers without support ignore the
  // header and the client simply runs single-threaded (graceful degradation).
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    next();
  });

  // Runtime asset root: BIOS, ROMs and self-hosted EmulatorJS live here so they can
  // be added/removed on the server WITHOUT rebuilding the frontend bundle.
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const assetsRoot = process.env.ASSETS_DIR
    ? path.resolve(process.env.ASSETS_DIR)
    : path.join(projectRoot, 'public');
  const romsDir = path.join(assetsRoot, 'roms');
  const biosDir = path.join(assetsRoot, 'bios');
  // EmulatorJS may be baked into the image (EMULATORJS_DIR) or live under ASSETS_DIR.
  const emulatorjsRoot = process.env.EMULATORJS_DIR
    ? path.resolve(process.env.EMULATORJS_DIR)
    : path.join(assetsRoot, 'emulatorjs');

  // Serve runtime assets directly (Range requests supported for large ROM files).
  const staticOpts = { index: false, fallthrough: true, maxAge: '1h' };
  app.use('/roms', express.static(romsDir, staticOpts));
  app.use('/bios', express.static(biosDir, staticOpts));
  app.use('/emulatorjs', express.static(emulatorjsRoot, staticOpts));

  /** Rescan the ROMs folder and refresh the authoritative game catalog. */
  function refreshCatalog() {
    const games = scanRomCatalog(romsDir);
    setGameCatalog(state, games);
    return games;
  }
  refreshCatalog();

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
      availableGames: (state.games || []).length,
      uptime: Math.round(process.uptime()),
    });
  });

  app.get('/api/stations', (_req, res) => {
    res.json(getPublicSnapshot(state));
  });

  // Dynamic game catalog scanned live from the ROMs folder.
  app.get('/api/games', (_req, res) => {
    res.json({ games: refreshCatalog() });
  });

  // ICE servers for WebRTC. STUN always; TURN (coturn) added with short-lived
  // HMAC credentials when TURN_HOST + TURN_SECRET are configured.
  app.get('/api/webrtc-config', (_req, res) => {
    res.json(buildIceServers(process.env));
  });

  // ---- Admin ROM management (token-protected, writes to ASSETS_DIR/roms) ----
  // Public capability probe so the UI can show the right message.
  app.get('/api/admin/config', (_req, res) => {
    res.json({
      uploadEnabled: isUploadEnabled(process.env),
      maxRomMb: Number(process.env.MAX_ROM_MB || 4096),
      maxBiosMb: Number(process.env.MAX_BIOS_MB || 32),
      biosExists: fs.existsSync(path.join(biosDir, BIOS_FILENAME)),
    });
  });

  // All other /api/admin/* routes require a valid ADMIN_TOKEN.
  app.use('/api/admin', (req, res, next) => {
    if (!isUploadEnabled(process.env)) {
      return res.status(503).json({ error: 'Upload dinonaktifkan: set ADMIN_TOKEN di server' });
    }
    if (!verifyAdminToken(req, process.env)) {
      return res.status(401).json({ error: 'Token admin tidak valid' });
    }
    next();
  });

  // Raw-body upload (client sends the file as the request body with an
  // X-Rom-Name header). Streams to disk with a size cap; no multipart parsing.
  app.post('/api/admin/roms', async (req, res) => {
    // X-Rom-Name is sent URL-encoded by the client (headers can't carry spaces
    // or non-ASCII); query.name arrives raw. Decode defensively.
    const rawName = req.get('x-rom-name') || req.query.name || '';
    let decoded = String(rawName);
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      /* keep raw if malformed */
    }
    const name = sanitizeRomFilename(decoded);
    if (!name) {
      return res.status(400).json({ error: 'Nama file tidak valid atau ekstensi ROM tidak didukung' });
    }
    const maxBytes = Math.max(1, Number(process.env.MAX_ROM_MB || 4096)) * 1024 * 1024;
    const dest = path.join(romsDir, name);
    try {
      fs.mkdirSync(romsDir, { recursive: true });
      const bytes = await streamToFile(req, dest, maxBytes);
      const games = refreshCatalog();
      io.emit('games:updated', { games });
      res.json({ ok: true, name, sizeBytes: bytes, totalGames: games.length });
    } catch (err) {
      if (err && /** @type {{ code?: string }} */ (err).code === 'PAYLOAD_TOO_LARGE') {
        return res.status(413).json({ error: `File melebihi batas ${process.env.MAX_ROM_MB || 4096} MB` });
      }
      res.status(500).json({ error: 'Upload gagal' });
    }
  });

  // Delete a ROM by filename.
  app.delete('/api/admin/roms/:name', (req, res) => {
    const name = sanitizeRomFilename(req.params.name);
    if (!name) return res.status(400).json({ error: 'Nama file tidak valid' });
    const target = path.join(romsDir, name);
    if (!fs.existsSync(target)) return res.status(404).json({ error: 'ROM tidak ditemukan' });
    try {
      fs.unlinkSync(target);
    } catch {
      return res.status(500).json({ error: 'Gagal menghapus' });
    }
    const games = refreshCatalog();
    io.emit('games:updated', { games });
    res.json({ ok: true, totalGames: games.length });
  });

  // ---- Admin BIOS management (writes ASSETS_DIR/bios/scph5501.bin) ----
  // BIOS status detail (authenticated).
  app.get('/api/admin/bios', (_req, res) => {
    const target = path.join(biosDir, BIOS_FILENAME);
    if (!fs.existsSync(target)) return res.json({ exists: false });
    const st = fs.statSync(target);
    res.json({ exists: true, name: BIOS_FILENAME, sizeBytes: st.size, lastModifiedMs: st.mtimeMs });
  });

  // Upload a BIOS file (raw body). Always stored as the canonical scph5501.bin.
  app.post('/api/admin/bios', async (req, res) => {
    const rawName = req.get('x-rom-name') || req.query.name || BIOS_FILENAME;
    let decoded = String(rawName);
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      /* keep raw if malformed */
    }
    if (!isAllowedBiosName(decoded)) {
      return res.status(400).json({ error: 'Ekstensi BIOS tidak didukung (pakai .bin/.rom/.dat/.md/.img)' });
    }
    const maxBytes = Math.max(1, Number(process.env.MAX_BIOS_MB || 32)) * 1024 * 1024;
    const dest = path.join(biosDir, BIOS_FILENAME);
    try {
      fs.mkdirSync(biosDir, { recursive: true });
      const bytes = await streamToFile(req, dest, maxBytes);
      res.json({ ok: true, name: BIOS_FILENAME, sizeBytes: bytes });
    } catch (err) {
      if (err && /** @type {{ code?: string }} */ (err).code === 'PAYLOAD_TOO_LARGE') {
        return res.status(413).json({ error: `File BIOS melebihi batas ${process.env.MAX_BIOS_MB || 32} MB` });
      }
      res.status(500).json({ error: 'Upload BIOS gagal' });
    }
  });

  // Delete the installed BIOS.
  app.delete('/api/admin/bios', (_req, res) => {
    const target = path.join(biosDir, BIOS_FILENAME);
    if (!fs.existsSync(target)) return res.status(404).json({ error: 'BIOS tidak ditemukan' });
    try {
      fs.unlinkSync(target);
    } catch {
      return res.status(500).json({ error: 'Gagal menghapus BIOS' });
    }
    res.json({ ok: true });
  });

  // Safe check for VPS-hosted PS1 BIOS, CHD cartridges, and self-hosted EmulatorJS files (prevents client 404 noise)
  app.get('/api/ps1-assets', (_req, res) => {
    // Always rescan so freshly uploaded/added ROMs are reflected immediately.
    refreshCatalog();

    /** @param {string} relUrl */
    const resolveAsset = (relUrl) => {
      const cleanRel = decodeURIComponent(String(relUrl || '').replace(/^\/+/, ''));
      const candidates = [
        path.join(assetsRoot, cleanRel),
        path.join(projectRoot, 'public', cleanRel),
        path.join(projectRoot, 'dist', cleanRel),
      ];
      return candidates.some((p) => fs.existsSync(p));
    };

    // Map EVERY catalog ROM (not just the current station assignments) so any
    // game chosen from the dropdown is recognized as ready.
    /** @type {Record<string, boolean>} */
    const roms = {};
    const catalog = state.games && state.games.length > 0 ? state.games : GAME_CATALOG;
    for (const g of catalog) roms[g.romUrl] = resolveAsset(g.romUrl);
    for (const st of state.stations.values()) {
      if (!(st.romUrl in roms)) roms[st.romUrl] = resolveAsset(st.romUrl);
    }

    const emulatorJsAvailable = [
      path.join(emulatorjsRoot, 'data', 'loader.js'),
      path.join(assetsRoot, 'emulatorjs', 'data', 'loader.js'),
    ].some((p) => fs.existsSync(p));

    res.json({
      biosAvailable: resolveAsset('/bios/scph5501.bin'),
      emulatorJsAvailable,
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
    // Immediately send current room snapshot so lobby preview is live & up to date
    refreshCatalog();
    socket.emit('room:init', {
      selfId: socket.id,
      ...getPublicSnapshot(state),
    });

    // Force a re-scan of the ROMs folder and push the updated catalog to this client
    socket.on('games:refresh', () => {
      socket.emit('games:updated', { games: refreshCatalog() });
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
