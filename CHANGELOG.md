# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Emulation acceleration (graphics + audio)** — the "game within a game" now runs much faster:
  - **WASM threads**: the server sends `Cross-Origin-Opener-Policy: same-origin` +
    `Cross-Origin-Embedder-Policy: credentialless`, enabling `crossOriginIsolated` → `SharedArrayBuffer`.
    `PS1Machine` sets `EJS_threads` **only when isolation is actually available** (the psx core does not
    *require* threads, so unsupported browsers gracefully stay single-threaded instead of erroring).
  - **No more zombie emulators**: `PS1Machine.halt()` fully tears down the live EmulatorJS instance
    (script + hidden host DOM + pause), and `EmulatorManager` now calls it whenever a TV stops being the
    local host seat (player left / switched TV / TV off). Previously each visited TV kept an emulator
    running its own render+audio loop in the background, which is what made play slow down over time.
  - **Texture upload cost**: the per-frame `CanvasTexture` now sets `generateMipmaps = false` (it is
    re-uploaded every frame, so per-frame mipmap regeneration was wasted GPU work).
  - **Audio**: `EJS_volume = 1` (EmulatorJS otherwise starts at 50%).
  - All 8 TV stations are data-driven and boot real PS1 emulation for whichever seat the local player
    occupies as P1 (verified: station generation, `/api/ps1-assets` gating, and the boot path).
- **BIOS upload from the admin panel** — alongside ROM management, the admin modal now has a **BIOS PS1**
  section: upload a BIOS file (`.bin/.rom/.dat/.md/.img`) and the server stores it as the canonical
  `ASSETS_DIR/bios/scph5501.bin` the emulator loads. Includes a status badge (installed / size / date),
  a **Ganti BIOS** (replace) button and **Hapus** (delete). New authenticated routes `GET/POST/DELETE
  /api/admin/bios`; `/api/admin/config` now reports `biosExists` + `maxBiosMb` (env `MAX_BIOS_MB`,
  default 32). This lets BIOS + ROM be fully provided from the browser without SSH/File Manager.

- **Expanded ruko + 8 TV stations** — the store floor is enlarged (interior now ~14×13 m, walls/floor
  scaled to match) and doubled to **8 TVs (4 per side wall)** arranged in rows facing a wider central
  aisle. Station layout is now generated from `SIDE_X` / `ROWS_Z` constants (`server/state.js`), so
  adding more rows is a one-line change; seats, colliders and the 3D rigs derive from it automatically.
  Kasir counter, snack rack and waiting bench relocated to the back-center / front corners to keep the
  aisle clear; an extra side-wall poster added. `ROOM_BOUNDS`, movement clamps and the title/follow
  camera framing were widened accordingly.

- **Choose-a-game-before-boot flow** — when a player sits as P1, the TV now shows a game-selection
  menu (list of ROMs) instead of auto-launching. The EmulatorJS core boots only after a game is
  picked. A **Ganti Game** button returns to the menu (stopping the emulator) so players can switch
  titles freely. (`EmulatorManager` `awaitingSelection` state + `renderSelectMenu`, `useMultiplayer`
  `startSelecting`/`confirmSelection`, `App` game-menu overlay.)

- **Dynamic PS1 ROM catalog** — backend scans a runtime assets folder (`ASSETS_DIR`, default
  `public/`) and lists every playable ROM in the in-TV game dropdown, no rebuild needed.
  - `server/roms.js`: extension→core detection (PS1 `chd/cue/bin/iso/pbp`, plus GBA/SNES/NES/N64/
    Sega/PCE), title from filename, unique ids, URL-encoded `romUrl`.
  - `server/state.js`: dynamic `state.games`, `setGameCatalog()`, `selectStationGame()` validation
    and per-station `core`.
  - New endpoints `GET /api/games`; catalog refresh on connect + `tv:selectGame`.
- **Runtime asset serving** — `/roms`, `/bios`, `/emulatorjs` served as static files (Range-capable
  for large ROMs) from `ASSETS_DIR`; `EMULATORJS_DIR` lets EmulatorJS live separately (baked image).
- **WebRTC TURN (coturn)** — `server/turn.js` builds short-lived HMAC credentials; `GET
  /api/webrtc-config` returns STUN + optional TURN; the client fetches ICE servers on connect and
  refreshes every ~25 min. Degrades to STUN-only when TURN is not configured. Ships
  `coturn/turnserver.conf.example`.
- **Admin ROM management from the web UI** — token/password-protected routes `GET /api/admin/config`,
  `POST /api/admin/roms` (streaming raw upload with size cap + anti path-traversal sanitizer),
  `DELETE /api/admin/roms/:name`; new `RomAdminModal` (progress, list, delete); uploads broadcast
  `games:updated` to all players.
- **Admin password protection** — the panel is gated by a password verified server-side against a
  hardcoded scrypt hash (`ADMIN_PASSWORD_HASH` in `server/admin.js`); `scripts/hash-password.mjs`
  rotates it.
- **Orientation-aware mobile layout** — `@media (orientation: portrait|landscape)` docks controls to
  the bottom in portrait (TV fills the top) and splits them LEFT/RIGHT in landscape (TV centered);
  safe-area insets + `viewport-fit=cover`.
- **Larger CRT view on phones** — `CameraController` seated framing is orientation-aware and pulls
  the camera closer so the game screen fills more of the display.
- **Asset seeding** — `scripts/seed-assets.mjs` copies EmulatorJS + BIOS (renamed to lowercase
  `scph5501.bin`) + ROMs into `ASSETS_DIR` in one step (local `public/` or VPS `/data/assets`).
- **Docker deployment** — multi-stage `Dockerfile` (Node 22) that builds the Vite bundle and bakes
  self-hosted EmulatorJS v4.2.3 into the image; `docker-compose.yml` mounts `./rentalps-assets:/data/assets`
  so BIOS/ROM/uploads survive image updates; GitHub Actions `.github/workflows/docker.yml`
  (typecheck + unit tests → buildx push `devlover0594/vrental:latest` + sha).
- **One-command deploy** — `deploy.sh` (pull → up → prune → health check) with a first-run reminder
  when BIOS/ROM are missing from the volume. EmulatorJS is baked, so only BIOS (1 file) + ROMs need a
  one-time drop (File Manager / `seed-assets.mjs` / UI upload); copyrighted BIOS/ROM are never baked
  into the public CI image.
- **Tests** — unit tests for ROM scanning, catalog re-pointing, TURN credentials, admin sanitizer /
  token / password / streaming, and the 4-player controls regression.

### Changed
- EmulatorJS is **self-hosted** (v4.2.3), not CDN; `EJS_Buttons` all hidden so only the 3D TV + custom
  gamepad are visible.
- `buildEmulatorJsDefaultControls()` now returns all **4 player slots** (`0..3`).
- `/api/ps1-assets` always rescans and maps **every** catalog ROM (not just current station URLs).
- `PS1Machine` re-fetches `/api/ps1-assets` per boot (no permanent cache).
- `EmulatorManager` shows a "MEMUAT EMULATOR PS1…" frame while the core loads instead of silently
  falling back to the built-in simulation.
- CI secret renamed to **`DOCKERHUB_TOKEN`**; image renamed to **`devlover0594/vrental`**.
- `.gitignore` now excludes `public/` and `rentalps-assets/` (large/copyrighted runtime assets never
  enter the repo or the CI image).

### Fixed
- **Selected ROM silently fell back to the built-in simulation instead of booting** — EmulatorJS is a
  page-level singleton, but `PS1Machine.boot()` gated on `!this.loaderScript`; a stale loader script from
  a previous boot made the gate fail, so `usingLiveEjs` stayed false and the TV showed the fake sim even
  though BIOS/ROM/EmulatorJS were all available. `boot()` now always tears down any prior instance
  (`halt()`) before starting, so every selection reliably boots the real game.
- **Emulator failures are now visible** — when EmulatorJS reports `failedToStart` (bad/incompatible ROM,
  e.g. a raw `.bin` that needs a `.cue`), the TV shows a clear "GAGAL MEMUAT ROM" screen instead of
  hanging on "MEMUAT EMULATOR PS1…" forever.
- **Seated TV perspective is now perfectly frontal** — the seated camera sits on the screen's normal
  axis at the screen-center height and looks straight at the center, removing the previous downward
  tilt that made the screen look asymmetric/keystoned ("tilted up").
- **CRT display comfort** — the TV screen now uses an unlit `MeshBasicMaterial` (tone-mapping off),
  which removes the specular/IBL **reflection/glare** and the ACES color wash, giving a crisp, vivid,
  easier-on-the-eyes image. The canvas is rendered at 2× resolution (512×384) with anisotropic
  filtering for sharpness when viewed close on phones. The standby screen's drawn "reflection"
  streaks were removed.
- **EmulatorJS boot crash** — `setupKeys()` in EmulatorJS 4.2.3 iterates players 0..3; the previous
  `EJS_defaultControls` only had slots 0 & 1, causing `Cannot read properties of undefined (reading
  '0')` and a hang on the loading screen. Now all four slots are provided.
- ROM/BIOS/EmulatorJS now actually boot real PS1 games (previously the app could fall back to the
  built-in demo simulation because `romReady` used a stale, station-only asset map).
- `EJS_Buttons` key typo `exitEmulador` → `exitEmulator` (removes "not a valid button" warning).
- `import type` removed from `.js` files; `X-Rom-Name` header is URL-encoded (spaces) and decoded
  server-side.

### Security
- Admin uploads require a password (scrypt hash) / optional `ADMIN_TOKEN`; filenames are sanitized
  against path traversal and restricted to known ROM extensions; upload size is capped
  (`MAX_ROM_MB`).

[Unreleased]: https://github.com/kornetkarawang/VRental/commits/main
