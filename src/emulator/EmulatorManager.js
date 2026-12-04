// @ts-check
import * as THREE from 'three';
import { CrtScreenController } from '../game/crtGame';
import { PS1Machine } from './PS1Machine.js';

/** @typedef {import('../game/types').GamepadState} GamepadState */
/** @typedef {import('../game/crtGame').CrtSerializableState} CrtSerializableState */

/**
 * Detects target EmulatorJS core from ROM filename extension.
 * @param {string} filename
 * @returns {'psx' | 'gba' | 'nes' | 'snes'}
 */
export function detectCoreFromFilename(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.gba')) return 'gba';
  if (lower.endsWith('.nes')) return 'nes';
  if (lower.endsWith('.sfc') || lower.endsWith('.smc')) return 'snes';
  return 'psx';
}

/**
 * Manages the hidden <canvas> emulator output, PS1Machine (EmulatorJS core: psx),
 * THREE.CanvasTexture binding, ROM loading (.chd/.bin/.iso/.gba),
 * canvas.captureStream(30) for WebRTC P1 Host, and remote MediaStream playback.
 */
export class EmulatorManager {
  /**
   * @param {string} stationId
   * @param {string} initialGameId
   * @param {{ romUrl?: string, biosUrl?: string, gameTitle?: string }} [machineConfig]
   */
  constructor(stationId, initialGameId = 'tekken3', machineConfig = {}) {
    this.stationId = stationId;
    this.crt = new CrtScreenController(initialGameId);
    this.canvas = this.crt.canvas;

    this.ps1Machine = new PS1Machine(stationId, machineConfig);
    this.wasHost = false;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    // The canvas is re-uploaded to the GPU every frame; skipping mipmaps avoids a
    // costly per-frame mipmap regeneration (big texture-update speedup).
    this.texture.generateMipmaps = false;
    // Sharper when the screen is viewed at an oblique angle.
    this.texture.anisotropy = 4;

    /** @type {{ name: string, core: 'psx' | 'gba' | 'nes' | 'snes', sizeKb: number, loadedAt: number } | null} */
    this.loadedRom = null;
    /** @type {MediaStream | null} */
    this.hostStream = null;
    /** @type {HTMLVideoElement | null} */
    this.remoteVideoEl = null;
    /** @type {CanvasRenderingContext2D | null} */
    this.ctx = this.canvas.getContext('2d');
    this.romBootTimer = 0;
    this.lastHostGameId = null;
  }

  /**
   * @param {string} gameId
   * @param {string} [romUrl]
   * @param {string} [gameTitle]
   * @param {string} [core]
   */
  setBuiltInGame(gameId, romUrl, gameTitle, core) {
    if (this.loadedRom) return;
    this.crt.setGame(gameId);
    if (romUrl || gameTitle || core) {
      this.ps1Machine.setCartridge(romUrl || this.ps1Machine.romUrl, gameTitle, core);
    }
  }

  /**
   * Loads a user-selected ROM (.chd/.bin/.iso/.gba/.nes/.sfc) into the station's PS1Machine & CRT canvas.
   * @param {File} file
   */
  async loadRom(file) {
    const core = detectCoreFromFilename(file.name);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    this.loadedRom = {
      name: file.name,
      core,
      sizeKb,
      loadedAt: Date.now(),
    };
    this.romBootTimer = 2.0;

    await this.ps1Machine.bootLocalFile(file, core);
    return this.loadedRom;
  }

  ejectRom() {
    this.loadedRom = null;
    this.romBootTimer = 0;
  }

  /**
   * Captures a 30fps MediaStream from the emulator canvas for WebRTC P2 & Spectator streaming.
   * @returns {MediaStream | null}
   */
  getOrCreateCaptureStream() {
    if (this.hostStream) return this.hostStream;
    const anyCanvas = /** @type {any} */ (this.canvas);
    if (typeof anyCanvas.captureStream === 'function') {
      this.hostStream = anyCanvas.captureStream(30);
      return this.hostStream;
    }
    return null;
  }

  /**
   * Attaches an incoming WebRTC MediaStream from P1 Host so P2 / Spectators see live video on the 3D TV.
   * @param {MediaStream} stream
   */
  attachRemoteVideoStream(stream) {
    if (!this.remoteVideoEl) {
      const video = document.createElement('video');
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      this.remoteVideoEl = video;
    }
    if (this.remoteVideoEl.srcObject !== stream) {
      this.remoteVideoEl.srcObject = stream;
      this.remoteVideoEl.play().catch(() => {});
    }
  }

  clearRemoteVideoStream() {
    if (this.remoteVideoEl) {
      this.remoteVideoEl.srcObject = null;
      this.remoteVideoEl = null;
    }
  }

  /**
   * Updates the emulator frame & THREE.CanvasTexture for this TV station.
   *
   * @param {{
   *   dt: number,
   *   isOn: boolean,
   *   billingSeconds: number,
    *   stationName: string,
    *   gameId?: string,
    *   romUrl?: string,
    *   gameTitle?: string,
    *   isHost: boolean,
    *   isUnattendedOn: boolean,
    *   awaitingSelection?: boolean,
    *   p1Pad: GamepadState,
   *   p2Pad: GamepadState | null,
   *   hasP2Human: boolean,
   *   remoteState: CrtSerializableState | undefined,
   *   onScore?: () => void,
   *   onBroadcastState?: (state: CrtSerializableState) => void,
   * }} params
   */
  update(params) {
    const {
      dt,
      isOn,
      billingSeconds,
      stationName,
      romUrl,
      gameTitle,
      isHost,
      isUnattendedOn,
      p1Pad,
      p2Pad,
      hasP2Human,
      remoteState,
      onScore,
      onBroadcastState,
      awaitingSelection = false,
    } = params;

    // Track host transitions. When a player newly sits (or the game changes while
    // seated), we STOP the emulator so the player is returned to the game menu
    // instead of a game auto-launching. A game only boots after it is chosen.
    const gameChanged = isHost && this.lastHostGameId != null && this.lastHostGameId !== params.gameId;

    // Tear down any live EmulatorJS instance when this TV is NOT the local player's
    // active host seat (TV off, player left, switched TV, or P2/spectator). This is
    // the key fix for emulation slowing down over time: without it every TV you sat
    // on keeps a zombie emulator running its own render+audio loop in the background.
    if (this.ps1Machine.isBooted && (!isOn || !isHost)) {
      this.ps1Machine.halt();
    }

    if (isOn && isHost && (!this.wasHost || gameChanged)) {
      this.wasHost = true;
      this.ps1Machine.halt();
      this.ejectRom();
    } else if (!isHost) {
      this.wasHost = false;
    }
    this.lastHostGameId = isHost ? params.gameId : null;

    // While the player is choosing, show the menu and do NOT boot or run the sim.
    if (isOn && isHost && awaitingSelection && this.ctx) {
      if (this.ps1Machine.isBooted) this.ps1Machine.halt();
      this.renderSelectMenu(stationName, billingSeconds);
      this.texture.needsUpdate = true;
      return;
    }

    // Selection confirmed -> boot the chosen cartridge (once).
    if (isOn && isHost && !this.ps1Machine.isBooted && !this.loadedRom) {
      this.ps1Machine.boot(romUrl || this.ps1Machine.romUrl, gameTitle || this.ps1Machine.gameTitle);
    }

    // Dispatch EmulatorJS default keyboard events for Player 1 and Player 2 when Host is active
    if (isOn && isHost) {
      this.ps1Machine.syncPadToEmulatorKeys('P1', p1Pad);
      if (hasP2Human && p2Pad) {
        this.ps1Machine.syncPadToEmulatorKeys('P2', p2Pad);
      }
    }

    const liveEjsCanvas = isOn && isHost ? this.ps1Machine.step(dt) : null;

    // 1. Live EmulatorJS <canvas> frame -> THREE.CanvasTexture
    if (isOn && isHost && liveEjsCanvas && this.ctx) {
      this.ctx.drawImage(liveEjsCanvas, 0, 0, this.canvas.width, this.canvas.height);
      this.texture.needsUpdate = true;
      return;
    }

    // 1b. EmulatorJS is the active engine but its canvas isn't ready yet ->
    // show a clear "loading" (or "failed") screen instead of the built-in simulation.
    if (
      isOn &&
      isHost &&
      this.ps1Machine.usingLiveEjs &&
      this.ps1Machine.bootStage === 'running' &&
      this.ctx
    ) {
      if (this.ps1Machine.bootFailed()) {
        this.renderEjsError(gameTitle || 'PlayStation', billingSeconds);
      } else {
        this.renderEjsLoading(gameTitle || 'PlayStation', billingSeconds);
      }
      this.texture.needsUpdate = true;
      return;
    }

    // 2. WebRTC remote stream from P1 -> P2 & Spectators
    if (
      isOn &&
      !isHost &&
      this.remoteVideoEl &&
      this.remoteVideoEl.readyState >= 2 &&
      this.ctx
    ) {
      this.ctx.drawImage(this.remoteVideoEl, 0, 0, this.canvas.width, this.canvas.height);
      this.texture.needsUpdate = true;
      return;
    }

    // 3. PS1 SCPH-5501 BIOS Boot Screen right when Player 1 sits down
    if (isOn && isHost && this.ps1Machine.isBooted && this.ps1Machine.bootStage === 'bios' && this.ctx) {
      this.ps1Machine.renderBiosBoot(this.ctx, this.canvas.width, this.canvas.height, billingSeconds);
      this.texture.needsUpdate = true;
      return;
    }

    // 4. Custom ROM local BIOS/input monitor
    if (isOn && this.loadedRom && this.ctx) {
      if (this.romBootTimer > 0) {
        this.romBootTimer = Math.max(0, this.romBootTimer - dt);
      }
      this.renderCustomRomFrame(p1Pad, billingSeconds);
      this.texture.needsUpdate = true;
      return;
    }

    // 5. Built-in interactive CRT game simulation / Remote state mirror
    if (isOn && (isHost || isUnattendedOn)) {
      this.crt.stepSimulation(dt, p1Pad, p2Pad, hasP2Human, onScore);
      if (isHost && onBroadcastState) {
        onBroadcastState(this.crt.getSerializableState());
      }
    } else if (isOn && remoteState) {
      this.crt.applyRemoteState(remoteState);
    }

    this.crt.render(isOn, billingSeconds, stationName);
    this.texture.needsUpdate = true;
  }

  /**
   * Renders the in-TV "select a game" menu backdrop while the player chooses.
   * @param {string} stationName
   * @param {number} billingSeconds
   */
  renderSelectMenu(stationName, billingSeconds) {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#0b0f18';
    ctx.fillRect(0, 0, w, h);

    // Header band
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h * 0.16);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PILIH GAME', w / 2, h * 0.11);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(`${stationName} · Pilih dari menu lalu main`, w / 2, h * 0.11 + 20);

    // Prompt box
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.12, h * 0.4, w * 0.76, h * 0.18);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('Ketuk game di daftar untuk memuat emulator', w / 2, h * 0.51);

    const mins = String(Math.floor(billingSeconds / 60)).padStart(2, '0');
    const secs = String(billingSeconds % 60).padStart(2, '0');
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`${mins}:${secs}`, w - 16, 24);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  }

  /**
   * Renders a "loading EmulatorJS" CRT frame while the real core is starting.
   * @param {string} gameTitle
   * @param {number} billingSeconds
   */
  renderEjsLoading(gameTitle, billingSeconds) {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('CORE: PSX', 8, 15);

    const mins = String(Math.floor(billingSeconds / 60)).padStart(2, '0');
    const secs = String(billingSeconds % 60).padStart(2, '0');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${mins}:${secs}`, w - 8, 15);
    ctx.textAlign = 'center';

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(String(gameTitle || 'PlayStation').slice(0, 28), w / 2, h / 2 - 6);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '10px monospace';
    ctx.fillText('MEMUAT EMULATOR PS1...', w / 2, h / 2 + 12);

    // Simple animated-looking progress bar
    const t = (Date.now() % 1500) / 1500;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(48, h / 2 + 24, w - 96, 8);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(48, h / 2 + 24, (w - 96) * t, 8);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  }

  /**
   * Renders a clear failure frame when EmulatorJS could not start the game
   * (bad/incompatible ROM) instead of hanging forever on the loading screen.
   * @param {string} gameTitle
   * @param {number} billingSeconds
   */
  renderEjsError(gameTitle, billingSeconds) {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#160a0c';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = '#fecaca';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('CORE: PSX · ERROR', 8, 15);

    const mins = String(Math.floor(billingSeconds / 60)).padStart(2, '0');
    const secs = String(billingSeconds % 60).padStart(2, '0');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${mins}:${secs}`, w - 8, 15);
    ctx.textAlign = 'center';

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('GAGAL MEMUAT ROM', w / 2, h / 2 - 10);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(String(gameTitle || '').slice(0, 26), w / 2, h / 2 + 8);

    ctx.fillStyle = '#f59e0b';
    ctx.font = '9px monospace';
    ctx.fillText('ROM mungkin rusak / format tidak didukung.', w / 2, h / 2 + 26);
    ctx.fillText('Coba .chd atau .cue, atau cek Console.', w / 2, h / 2 + 40);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  }

  /**
   * Renders a custom ROM BIOS / interactive test screen when a .bin/.iso/.gba file is loaded.
   * @param {GamepadState} pad
   * @param {number} billingSeconds
   */
  renderCustomRomFrame(pad, billingSeconds) {
    if (!this.ctx || !this.loadedRom) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = this.loadedRom.core === 'gba' ? '#1e1b4b' : '#090d16';
    ctx.fillRect(0, 0, w, h);

    // Header bar
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`CORE: ${this.loadedRom.core.toUpperCase()}`, 8, 16);

    const mins = String(Math.floor(billingSeconds / 60)).padStart(2, '0');
    const secs = String(billingSeconds % 60).padStart(2, '0');
    ctx.textAlign = 'right';
    ctx.fillText(`${mins}:${secs}`, w - 8, 16);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.loadedRom.name.slice(0, 26), w / 2, 54);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    ctx.fillText(
      this.romBootTimer > 0 ? 'MEMBACA BIOS & ISO HEADER...' : `SIAP DIMAINKAN (${this.loadedRom.sizeKb} KB)`,
      w / 2,
      74,
    );

    // Live interactive controller input readout inside the ROM screen
    const activeButtons = [];
    if (pad.up) activeButtons.push('UP');
    if (pad.down) activeButtons.push('DOWN');
    if (pad.left) activeButtons.push('LEFT');
    if (pad.right) activeButtons.push('RIGHT');
    if (pad.triangle) activeButtons.push('△');
    if (pad.circle) activeButtons.push('○');
    if (pad.cross) activeButtons.push('×');
    if (pad.square) activeButtons.push('□');
    if (pad.l1) activeButtons.push('L1');
    if (pad.l2) activeButtons.push('L2');
    if (pad.r1) activeButtons.push('R1');
    if (pad.r2) activeButtons.push('R2');
    if (pad.start) activeButtons.push('START');
    if (pad.select) activeButtons.push('SELECT');

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 96, w - 48, 52);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(24, 96, w - 48, 52);

    ctx.fillStyle = activeButtons.length > 0 ? '#4ade80' : '#64748b';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(
      activeButtons.length > 0 ? activeButtons.join(' ') : 'TEKAN TOMBOL STIK...',
      w / 2,
      126,
    );
    ctx.textAlign = 'left';

    // CRT scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
  }

  dispose() {
    this.ps1Machine.dispose();
    this.clearRemoteVideoStream();
    if (this.hostStream) {
      this.hostStream.getTracks().forEach((t) => t.stop());
      this.hostStream = null;
    }
    this.texture.dispose();
  }
}
