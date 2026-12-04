// @ts-check

/** @typedef {import('../game/types').GamepadState} GamepadState */
/** @typedef {keyof GamepadState} PadButtonKey */

export const PS1_BIOS_URL = '/bios/scph5501.bin';
export const EMULATORJS_LOADER_URL = '/emulatorjs/data/loader.js';

/** @type {Record<string, { gameId: string, title: string, romUrl: string, biosUrl: string }>} */
export const STATION_CARTRIDGES = {
  'tv-1': { gameId: 'tekken3', title: 'Tekken 3', romUrl: '/roms/tekken3.chd', biosUrl: PS1_BIOS_URL },
  'tv-2': { gameId: 'ctr', title: 'Crash Team Racing', romUrl: '/roms/ctr.chd', biosUrl: PS1_BIOS_URL },
  'tv-3': { gameId: 'winning_eleven', title: 'Winning Eleven', romUrl: '/roms/winning_eleven.chd', biosUrl: PS1_BIOS_URL },
  'tv-4': { gameId: 'bishibashi', title: 'Bishi Bashi Special', romUrl: '/roms/bishibashi.chd', biosUrl: PS1_BIOS_URL },
};

/**
 * Default EmulatorJS keyboard mappings for Player 1 and Player 2 (core: psx).
 * @type {Record<'P1' | 'P2', Record<PadButtonKey, { key: string, code: string, keyCode: number, ejsValue: string, ejsIndex: number, ejsButton2: string }>>}
 */
export const EJS_KEY_BINDINGS = {
  P1: {
    cross: { key: 'x', code: 'KeyX', keyCode: 88, ejsValue: 'x', ejsIndex: 0, ejsButton2: 'BUTTON_2' },
    square: { key: 's', code: 'KeyS', keyCode: 83, ejsValue: 's', ejsIndex: 1, ejsButton2: 'BUTTON_4' },
    select: { key: 'v', code: 'KeyV', keyCode: 86, ejsValue: 'v', ejsIndex: 2, ejsButton2: 'SELECT' },
    start: { key: 'Enter', code: 'Enter', keyCode: 13, ejsValue: 'enter', ejsIndex: 3, ejsButton2: 'START' },
    up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38, ejsValue: 'up arrow', ejsIndex: 4, ejsButton2: 'DPAD_UP' },
    down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, ejsValue: 'down arrow', ejsIndex: 5, ejsButton2: 'DPAD_DOWN' },
    left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37, ejsValue: 'left arrow', ejsIndex: 6, ejsButton2: 'DPAD_LEFT' },
    right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, ejsValue: 'right arrow', ejsIndex: 7, ejsButton2: 'DPAD_RIGHT' },
    circle: { key: 'z', code: 'KeyZ', keyCode: 90, ejsValue: 'z', ejsIndex: 8, ejsButton2: 'BUTTON_1' },
    triangle: { key: 'a', code: 'KeyA', keyCode: 65, ejsValue: 'a', ejsIndex: 9, ejsButton2: 'BUTTON_3' },
    l1: { key: 'q', code: 'KeyQ', keyCode: 81, ejsValue: 'q', ejsIndex: 10, ejsButton2: 'LEFT_TOP_SHOULDER' },
    r1: { key: 'e', code: 'KeyE', keyCode: 69, ejsValue: 'e', ejsIndex: 11, ejsButton2: 'RIGHT_TOP_SHOULDER' },
    l2: { key: 'Tab', code: 'Tab', keyCode: 9, ejsValue: 'tab', ejsIndex: 12, ejsButton2: 'LEFT_BOTTOM_SHOULDER' },
    r2: { key: 'r', code: 'KeyR', keyCode: 82, ejsValue: 'r', ejsIndex: 13, ejsButton2: 'RIGHT_BOTTOM_SHOULDER' },
  },
  P2: {
    cross: { key: 'u', code: 'KeyU', keyCode: 85, ejsValue: 'u', ejsIndex: 0, ejsButton2: 'BUTTON_2' },
    square: { key: 'h', code: 'KeyH', keyCode: 72, ejsValue: 'h', ejsIndex: 1, ejsButton2: 'BUTTON_4' },
    select: { key: 'Backspace', code: 'Backspace', keyCode: 8, ejsValue: 'backspace', ejsIndex: 2, ejsButton2: 'SELECT' },
    start: { key: 'p', code: 'KeyP', keyCode: 80, ejsValue: 'p', ejsIndex: 3, ejsButton2: 'START' },
    up: { key: 'i', code: 'KeyI', keyCode: 73, ejsValue: 'i', ejsIndex: 4, ejsButton2: 'DPAD_UP' },
    down: { key: 'k', code: 'KeyK', keyCode: 75, ejsValue: 'k', ejsIndex: 5, ejsButton2: 'DPAD_DOWN' },
    left: { key: 'j', code: 'KeyJ', keyCode: 74, ejsValue: 'j', ejsIndex: 6, ejsButton2: 'DPAD_LEFT' },
    right: { key: 'l', code: 'KeyL', keyCode: 76, ejsValue: 'l', ejsIndex: 7, ejsButton2: 'DPAD_RIGHT' },
    circle: { key: 'o', code: 'KeyO', keyCode: 79, ejsValue: 'o', ejsIndex: 8, ejsButton2: 'BUTTON_1' },
    triangle: { key: 'y', code: 'KeyY', keyCode: 89, ejsValue: 'y', ejsIndex: 9, ejsButton2: 'BUTTON_3' },
    l1: { key: '7', code: 'Digit7', keyCode: 55, ejsValue: '7', ejsIndex: 10, ejsButton2: 'LEFT_TOP_SHOULDER' },
    r1: { key: '9', code: 'Digit9', keyCode: 57, ejsValue: '9', ejsIndex: 11, ejsButton2: 'RIGHT_TOP_SHOULDER' },
    l2: { key: '8', code: 'Digit8', keyCode: 56, ejsValue: '8', ejsIndex: 12, ejsButton2: 'LEFT_BOTTOM_SHOULDER' },
    r2: { key: '0', code: 'Digit0', keyCode: 48, ejsValue: '0', ejsIndex: 13, ejsButton2: 'RIGHT_BOTTOM_SHOULDER' },
  },
};

/** @type {WeakSet<Event>} */
const SYNTHETIC_EJS_EVENTS = new WeakSet();

/**
 * Checks whether a KeyboardEvent was synthesized by PS1Machine for EmulatorJS.
 * Prevents VirtualController from re-capturing its own forwarded EmulatorJS events.
 * @param {Event} evt
 * @returns {boolean}
 */
export function isSyntheticEmulatorKeyEvent(evt) {
  return SYNTHETIC_EJS_EVENTS.has(evt);
}

/**
 * Builds the `window.EJS_defaultControls` structure for Players 1-4 (indices 0-3).
 * EmulatorJS 4.2.3 iterates all 4 player slots in setupKeys(), so 2 & 3 MUST
 * exist (even empty) or it throws "Cannot read properties of undefined".
 */
export function buildEmulatorJsDefaultControls() {
  /** @type {Record<number, Record<number, { value: string, value2: string }>>} */
  const controls = { 0: {}, 1: {}, 2: {}, 3: {} };
  for (const binding of Object.values(EJS_KEY_BINDINGS.P1)) {
    controls[0][binding.ejsIndex] = { value: binding.ejsValue, value2: binding.ejsButton2 };
  }
  for (const binding of Object.values(EJS_KEY_BINDINGS.P2)) {
    controls[1][binding.ejsIndex] = { value: binding.ejsValue, value2: binding.ejsButton2 };
  }
  return controls;
}

/**
 * Fetch the server's PS1 asset availability. Fetched fresh on each boot so a
 * ROM selected/uploaded after page load is recognized immediately (no stale cache).
 */
async function fetchPs1AssetsStatus() {
  if (typeof fetch !== 'function') {
    return { biosAvailable: false, emulatorJsAvailable: false, roms: {} };
  }
  try {
    const res = await fetch('/api/ps1-assets', { cache: 'no-store' });
    return res.ok
      ? await res.json()
      : { biosAvailable: false, emulatorJsAvailable: false, roms: {} };
  } catch {
    return { biosAvailable: false, emulatorJsAvailable: false, roms: {} };
  }
}

/**
 * PS1Machine encapsulates an EmulatorJS (`core: 'psx'`) instance bound to a specific 3D CRT TV station.
 * - Loads each station's default CHD cartridge (`/roms/*.chd`) with `/bios/scph5501.bin`.
 * - Hides all EmulatorJS toolbars so only the 3D TV screen and VirtualController UI remain visible.
 * - Maps VirtualController P1 & P2 inputs into EmulatorJS default keyboard events.
 */
export class PS1Machine {
  /**
   * @param {string} stationId
   * @param {{ romUrl?: string, biosUrl?: string, gameTitle?: string }} [config]
   */
  constructor(stationId, config = {}) {
    const preset = STATION_CARTRIDGES[stationId] || STATION_CARTRIDGES['tv-1'];
    this.stationId = stationId;
    this.core = 'psx';
    this.romUrl = config.romUrl || preset.romUrl;
    this.biosUrl = config.biosUrl || preset.biosUrl || PS1_BIOS_URL;
    this.gameTitle = config.gameTitle || preset.title;

    /** @type {'idle' | 'bios' | 'running'} */
    this.bootStage = 'idle';
    this.biosTimer = 0;
    this.isBooted = false;
    this.usingLiveEjs = false;

    /** @type {HTMLElement | null} */
    this.hostContainer = null;
    /** @type {HTMLScriptElement | null} */
    this.loaderScript = null;
    /** @type {string | null} */
    this.activeObjectUrl = null;

    /** @type {Record<'P1' | 'P2', Partial<Record<PadButtonKey, boolean>>>} */
    this.lastPads = { P1: {}, P2: {} };
  }

  /**
   * @param {string} romUrl
   * @param {string} [gameTitle]
   * @param {string} [core]
   */
  setCartridge(romUrl, gameTitle, core) {
    if (core && core !== this.core) {
      this.core = /** @type {'psx' | 'gba' | 'nes' | 'snes'} */ (core);
    }
    if (romUrl && romUrl !== this.romUrl) {
      this.romUrl = romUrl;
      if (gameTitle) this.gameTitle = gameTitle;
      if (this.isBooted) {
        this.boot(this.romUrl, this.gameTitle);
      }
    } else if (gameTitle) {
      this.gameTitle = gameTitle;
    }
  }

  /**
   * Boots the PS1 machine with the specified cartridge (or default station CHD) and SCPH-5501 BIOS.
   * Called automatically when Player 1 sits on this TV's chair.
   *
   * @param {string} [romUrl]
   * @param {string} [gameTitle]
   */
  async boot(romUrl, gameTitle) {
    if (romUrl) this.romUrl = romUrl;
    if (gameTitle) this.gameTitle = gameTitle;

    // Always start from a clean slate. EmulatorJS is a page-level singleton, so a
    // stale loader script from a previous boot would make the `!this.loaderScript`
    // guard below skip live emulation and the TV would silently fall back to the
    // built-in simulation (the "game doesn't appear" bug). Halt first, then boot.
    this.halt();

    this.isBooted = true;
    this.bootStage = 'bios';
    this.biosTimer = 1.5;

    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    this.ensureHiddenHostContainer();

    const win = /** @type {any} */ (window);
    win.EJS_player = `#ps1-machine-${this.stationId}`;
    win.EJS_core = this.core;
    win.EJS_gameUrl = this.romUrl;
    win.EJS_gameName = this.gameTitle;
    win.EJS_biosUrl = this.core === 'psx' ? this.biosUrl : '';
    win.EJS_pathtodata = '/emulatorjs/data/';
    win.EJS_startOnLoaded = true;
    win.EJS_disableDatabases = true;
    // Graphics/CPU acceleration: enable WASM threads ONLY when SharedArrayBuffer is
    // actually available (cross-origin isolation via COOP/COEP headers). The psx core
    // does NOT require threads, so when isolation is off we leave it single-threaded
    // (still boots) instead of tripping EmulatorJS's "threads but SAB unavailable" error.
    win.EJS_threads = Boolean(win.crossOriginIsolated);
    // Full audio volume by default (EmulatorJS otherwise starts at 0.5).
    win.EJS_volume = 1;
    win.EJS_defaultControls = buildEmulatorJsDefaultControls();
    // Hide all EmulatorJS toolbar buttons so only our custom 3D CRT + VirtualController remain visible
    win.EJS_Buttons = {
      playPause: false,
      restart: false,
      mute: false,
      settings: false,
      fullscreen: false,
      saveState: false,
      loadState: false,
      screenRecord: false,
      gamepad: false,
      cheat: false,
      volume: false,
      saveSavFiles: false,
      loadSavFiles: false,
      quickSave: false,
      quickLoad: false,
      screenshot: false,
      cacheManager: false,
      exitEmulator: false,
    };

    const assets = await fetchPs1AssetsStatus();
    const isBlobRom = this.romUrl.startsWith('blob:');
    const romReady = isBlobRom || Boolean(assets.roms?.[this.romUrl]);
    const needsBios = this.core === 'psx';

    if (assets.emulatorJsAvailable && (!needsBios || assets.biosAvailable) && romReady && !this.loaderScript) {
      this.usingLiveEjs = true;
      const script = document.createElement('script');
      script.src = EMULATORJS_LOADER_URL;
      script.async = true;
      script.dataset.ps1Station = this.stationId;
      script.onerror = () => {
        this.usingLiveEjs = false;
      };
      document.body.appendChild(script);
      this.loaderScript = script;
    } else {
      this.usingLiveEjs = false;
    }
  }

  /**
   * Boots a user-chosen local File (.chd/.bin/.iso) inside this PS1Machine.
   * @param {File} file
   * @param {'psx' | 'gba' | 'nes' | 'snes'} core
   */
  async bootLocalFile(file, core = 'psx') {
    if (this.activeObjectUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.activeObjectUrl);
    }
    this.core = /** @type {'psx'} */ (core);
    if (typeof URL !== 'undefined') {
      this.activeObjectUrl = URL.createObjectURL(file);
      await this.boot(this.activeObjectUrl, file.name);
    }
  }

  ensureHiddenHostContainer() {
    if (this.hostContainer || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.id = `ps1-machine-${this.stationId}`;
    el.className = 'ps1-ejs-hidden-host';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    this.hostContainer = el;
  }

  /**
   * Returns the live EmulatorJS `<canvas>` element when real EmulatorJS is running.
   * @returns {HTMLCanvasElement | null}
   */
  getLiveEmulatorCanvas() {
    if (!this.usingLiveEjs || !this.hostContainer) return null;
    const canvas = this.hostContainer.querySelector('canvas');
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      return canvas;
    }
    return null;
  }

  /**
   * True when EmulatorJS reported a fatal start failure (e.g. an incompatible or
   * corrupt ROM). Lets the UI show a clear error instead of hanging on "loading".
   * @returns {boolean}
   */
  bootFailed() {
    if (!this.usingLiveEjs || typeof window === 'undefined') return false;
    const em = /** @type {any} */ (window).EJS_emulator;
    return Boolean(em && em.failedToStart);
  }

  /**
   * Advances BIOS boot timer and copies live EmulatorJS frame if available.
   * @param {number} dt
   * @returns {HTMLCanvasElement | null}
   */
  step(dt) {
    if (!this.isBooted) return null;
    if (this.bootStage === 'bios') {
      this.biosTimer = Math.max(0, this.biosTimer - dt);
      if (this.biosTimer <= 0) {
        this.bootStage = 'running';
      }
    }
    return this.getLiveEmulatorCanvas();
  }

  shutdown() {
    this.isBooted = false;
    this.bootStage = 'idle';
    this.biosTimer = 0;
    this.lastPads = { P1: {}, P2: {} };
  }

  /**
   * Full teardown of the live EmulatorJS instance (script + hidden host DOM) so it
   * stops running its own render/audio loop. Call this whenever the station is no
   * longer the local host (player left / switched TV / TV off) to prevent zombie
   * emulator instances from accumulating and slowing the page over time.
   */
  halt() {
    this.shutdown();
    this.usingLiveEjs = false;
    if (typeof window !== 'undefined') {
      const em = /** @type {any} */ (window).EJS_emulator;
      if (em && typeof em.pause === 'function') {
        try {
          em.pause();
        } catch {
          /* ignore */
        }
      }
    }
    if (this.loaderScript) {
      this.loaderScript.remove();
      this.loaderScript = null;
    }
    if (this.hostContainer) {
      this.hostContainer.remove();
      this.hostContainer = null;
    }
  }

  /**
   * Dispatches EmulatorJS default keyboard events whenever P1 or P2 VirtualController button state changes.
   *
   * @param {'P1' | 'P2'} slot
   * @param {GamepadState} nextPad
   */
  syncPadToEmulatorKeys(slot, nextPad) {
    const prevPad = this.lastPads[slot] || {};
    const bindings = EJS_KEY_BINDINGS[slot];
    /** @type {Array<{ button: PadButtonKey, type: 'keydown' | 'keyup', key: string, code: string }>} */
    const dispatched = [];

    const target = this.getLiveEmulatorCanvas() || (typeof window !== 'undefined' ? window : null);

    (/** @type {PadButtonKey[]} */ (Object.keys(bindings))).forEach((btnKey) => {
      const wasPressed = Boolean(prevPad[btnKey]);
      const isPressed = Boolean(nextPad[btnKey]);
      if (wasPressed === isPressed) return;

      prevPad[btnKey] = isPressed;
      const spec = bindings[btnKey];
      const eventType = isPressed ? 'keydown' : 'keyup';
      dispatched.push({ button: btnKey, type: eventType, key: spec.key, code: spec.code });

      if (target && typeof KeyboardEvent !== 'undefined') {
        const evt = new KeyboardEvent(eventType, {
          key: spec.key,
          code: spec.code,
          keyCode: spec.keyCode,
          which: spec.keyCode,
          bubbles: true,
          cancelable: true,
        });
        SYNTHETIC_EJS_EVENTS.add(evt);
        target.dispatchEvent(evt);
      }
    });

    this.lastPads[slot] = prevPad;
    return dispatched;
  }

  /**
   * Renders the PS1 SCPH-5501 BIOS boot sequence onto the 3D CRT CanvasTexture.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} w
   * @param {number} h
   * @param {number} billingSeconds
   */
  renderBiosBoot(ctx, w, h, billingSeconds) {
    const progress = 1 - Math.min(1, this.biosTimer / 1.5);

    ctx.fillStyle = progress < 0.45 ? '#f8fafc' : '#0b0e18';
    ctx.fillRect(0, 0, w, h);

    if (progress < 0.45) {
      // Classic white SCE PlayStation 1 Diamond BIOS Boot Screen
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(w / 2, 34);
      ctx.lineTo(w / 2 + 28, 66);
      ctx.lineTo(w / 2, 98);
      ctx.lineTo(w / 2 - 28, 66);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(w / 2, 46);
      ctx.lineTo(w / 2 + 16, 66);
      ctx.lineTo(w / 2, 86);
      ctx.lineTo(w / 2 - 16, 66);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sony Computer Entertainment', w / 2, 122);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#475569';
      ctx.fillText(`BIOS: ${this.biosUrl}`, w / 2, 142);
      ctx.textAlign = 'left';
    } else {
      // Dark PSX Disc Boot Screen
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PlayStation · Core PSX', w / 2, 58);

      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(this.gameTitle, w / 2, 86);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '10px monospace';
      ctx.fillText(`BOOTING: ${this.romUrl}`, w / 2, 108);

      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`BIOS ${this.biosUrl} OK`, w / 2, 128);

      // Progress bar
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(48, 146, w - 96, 8);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(48, 146, (w - 96) * Math.min(1, (progress - 0.45) / 0.55), 8);
      ctx.textAlign = 'left';
    }

    const mins = String(Math.floor(billingSeconds / 60)).padStart(2, '0');
    const secs = String(billingSeconds % 60).padStart(2, '0');
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(w - 52, 4, 46, 15);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${mins}:${secs}`, w - 8, 15);
    ctx.textAlign = 'left';

    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
  }

  dispose() {
    this.shutdown();
    if (this.activeObjectUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (this.loaderScript) {
      this.loaderScript.remove();
      this.loaderScript = null;
    }
    if (this.hostContainer) {
      this.hostContainer.remove();
      this.hostContainer = null;
    }
  }
}
