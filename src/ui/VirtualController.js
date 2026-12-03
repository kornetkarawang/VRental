// @ts-check
import { EJS_KEY_BINDINGS, isSyntheticEmulatorKeyEvent } from '../emulator/PS1Machine.js';
import { soundEngine } from '../game/audio';
import { createEmptyGamepad } from '../game/types';

/** @typedef {import('../game/types').GamepadState} GamepadState */
/** @typedef {keyof GamepadState} PadButtonKey */

/** @type {Record<string, PadButtonKey>} */
const KEY_MAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyJ: 'square',
  KeyZ: 'square',
  KeyK: 'cross',
  KeyX: 'cross',
  KeyL: 'circle',
  KeyC: 'circle',
  KeyI: 'triangle',
  KeyV: 'triangle',
  KeyQ: 'l1',
  Digit1: 'l2',
  KeyR: 'r1',
  Digit3: 'r2',
  Enter: 'start',
  ShiftLeft: 'select',
  ShiftRight: 'select',
};

/**
 * PlayStation DualShock-style Virtual Controller overlay.
 * Supports multi-touch (simultaneous D-Pad + Face/Shoulder buttons) and PC keyboard mapping.
 */
export class VirtualController {
  /**
   * @param {HTMLElement} container
   * @param {{
   *   slotLabel: 'P1' | 'P2',
   *   gamepadRef: { current: GamepadState },
   *   onButtonChange: (next: GamepadState) => void,
   *   onLoadRom: (file: File) => void,
   *   onStandUp: () => void,
   * }} options
   */
  constructor(container, options) {
    this.container = container;
    this.options = options;
    /** @type {Map<number, { key: PadButtonKey, el: HTMLButtonElement }>} */
    this.activePointers = new Map();
    /** @type {Map<PadButtonKey, HTMLButtonElement>} */
    this.buttonEls = new Map();

    this.root = document.createElement('div');
    this.root.dataset.testid = 'virtual-gamepad';
    this.root.className = 'ps-virtual-controller';

    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = '.chd,.bin,.iso,.gba,.nes,.sfc,.smc,.zip';
    this.fileInput.className = 'hidden';
    this.fileInput.setAttribute('aria-label', 'Pilih file ROM (.chd/.bin/.iso/.gba)');

    this.buildDOM();
    this.bindKeyboard();
    this.container.appendChild(this.root);
  }

  /**
   * @param {PadButtonKey} key
   * @param {boolean} pressed
   */
  setButtonState(key, pressed) {
    const pad = this.options.gamepadRef.current;
    if (pad[key] === pressed) return;
    const next = { ...pad, [key]: pressed };
    this.options.gamepadRef.current = next;
    this.options.onButtonChange(next);

    const el = this.buttonEls.get(key);
    if (el) {
      el.classList.toggle('is-active', pressed);
      el.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    }

    if (pressed) {
      const pitch =
        key === 'cross' ? 520 : key === 'circle' ? 580 : key === 'triangle' ? 640 : 440;
      soundEngine.playButtonPress(pitch);
    }
  }

  /**
   * @param {PadButtonKey} key
   * @param {string} label
   * @param {string} innerHtml
   * @param {string} extraClass
   */
  createPadButton(key, label, innerHtml, extraClass) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ps-btn ${extraClass}`;
    btn.dataset.btn = key;
    btn.dataset.ejsKey = EJS_KEY_BINDINGS[this.options.slotLabel]?.[key]?.code || '';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = innerHtml;

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      this.activePointers.set(e.pointerId, { key, el: btn });
      this.setButtonState(key, true);
    });

    /** @param {PointerEvent} e */
    const release = (e) => {
      e.preventDefault();
      const tracked = this.activePointers.get(e.pointerId);
      if (tracked) {
        this.activePointers.delete(e.pointerId);
        // Only release if no other pointer is holding the same button
        const stillHeld = Array.from(this.activePointers.values()).some((v) => v.key === tracked.key);
        if (!stillHeld) {
          this.setButtonState(tracked.key, false);
        }
      } else {
        this.setButtonState(key, false);
      }
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);

    this.buttonEls.set(key, btn);
    return btn;
  }

  buildDOM() {
    const { slotLabel } = this.options;

    // Top-left L2 / L1 Shoulder Triggers
    const leftShoulders = document.createElement('div');
    leftShoulders.className = 'ps-cluster ps-shoulders-left';
    leftShoulders.appendChild(this.createPadButton('l2', 'L2 Trigger', 'L2 <span class="ps-key">[1]</span>', 'ps-shoulder'));
    leftShoulders.appendChild(this.createPadButton('l1', 'L1 Shoulder', 'L1 <span class="ps-key">[Q]</span>', 'ps-shoulder'));

    // Top-right R1 / R2 Shoulder Triggers
    const rightShoulders = document.createElement('div');
    rightShoulders.className = 'ps-cluster ps-shoulders-right';
    rightShoulders.appendChild(this.createPadButton('r1', 'R1 Shoulder', 'R1 <span class="ps-key">[R]</span>', 'ps-shoulder'));
    rightShoulders.appendChild(this.createPadButton('r2', 'R2 Trigger', 'R2 <span class="ps-key">[3]</span>', 'ps-shoulder'));

    // Bottom-Left D-Pad Cluster
    const leftCluster = document.createElement('div');
    leftCluster.className = 'ps-cluster ps-pad-left';

    const leftMeta = document.createElement('div');
    leftMeta.className = 'ps-cluster-meta';
    leftMeta.textContent = `${slotLabel} · WASD / Panah`;
    leftCluster.appendChild(leftMeta);

    const dpadGrid = document.createElement('div');
    dpadGrid.className = 'ps-cross-grid';
    dpadGrid.appendChild(document.createElement('div'));
    dpadGrid.appendChild(
      this.createPadButton(
        'up',
        'D-Pad Atas',
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 2L14 11H2L8 2Z"/></svg>',
        'ps-dpad',
      ),
    );
    dpadGrid.appendChild(document.createElement('div'));
    dpadGrid.appendChild(
      this.createPadButton(
        'left',
        'D-Pad Kiri',
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M2 8L11 2V14L2 8Z"/></svg>',
        'ps-dpad',
      ),
    );
    const centerCap = document.createElement('div');
    centerCap.className = 'ps-dpad-center';
    dpadGrid.appendChild(centerCap);
    dpadGrid.appendChild(
      this.createPadButton(
        'right',
        'D-Pad Kanan',
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M14 8L5 14V2L14 8Z"/></svg>',
        'ps-dpad',
      ),
    );
    dpadGrid.appendChild(document.createElement('div'));
    dpadGrid.appendChild(
      this.createPadButton(
        'down',
        'D-Pad Bawah',
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 14L2 5H14L8 14Z"/></svg>',
        'ps-dpad',
      ),
    );
    dpadGrid.appendChild(document.createElement('div'));
    leftCluster.appendChild(dpadGrid);

    // Bottom-Center Select, Start, Load ROM, Berdiri dari Kursi
    const centerBar = document.createElement('div');
    centerBar.className = 'ps-cluster ps-center-bar';

    const sysRow = document.createElement('div');
    sysRow.className = 'ps-sys-row';
    sysRow.appendChild(this.createPadButton('select', 'Select', 'SELECT', 'ps-sys-btn'));
    sysRow.appendChild(this.createPadButton('start', 'Start', 'START', 'ps-sys-btn'));
    centerBar.appendChild(sysRow);

    const actionRow = document.createElement('div');
    actionRow.className = 'ps-sys-row';

    const romBtn = document.createElement('button');
    romBtn.type = 'button';
    romBtn.className = 'ps-action-pill ps-rom-btn';
    romBtn.textContent = 'Load ROM (.bin/.iso/.gba)';
    romBtn.addEventListener('click', () => this.fileInput.click());

    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (file) {
        this.options.onLoadRom(file);
        this.fileInput.value = '';
      }
    });

    const standBtn = document.createElement('button');
    standBtn.type = 'button';
    standBtn.className = 'ps-action-pill ps-stand-btn';
    standBtn.textContent = 'Berdiri dari Kursi';
    standBtn.addEventListener('click', () => this.options.onStandUp());

    actionRow.appendChild(romBtn);
    actionRow.appendChild(standBtn);
    centerBar.appendChild(actionRow);

    // Bottom-Right PlayStation Face Buttons
    const rightCluster = document.createElement('div');
    rightCluster.className = 'ps-cluster ps-pad-right';

    const rightMeta = document.createElement('div');
    rightMeta.className = 'ps-cluster-meta';
    rightMeta.textContent = 'Z/X/C/V · Aksi';
    rightCluster.appendChild(rightMeta);

    const faceGrid = document.createElement('div');
    faceGrid.className = 'ps-cross-grid';
    faceGrid.appendChild(document.createElement('div'));
    faceGrid.appendChild(
      this.createPadButton(
        'triangle',
        'Segitiga (Triangle)',
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5"><polygon points="12 4 21 19 3 19"/></svg>',
        'ps-face ps-triangle',
      ),
    );
    faceGrid.appendChild(document.createElement('div'));
    faceGrid.appendChild(
      this.createPadButton(
        'square',
        'Kotak (Square)',
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2.5"><rect x="4" y="4" width="16" height="16" rx="1.5"/></svg>',
        'ps-face ps-square',
      ),
    );
    faceGrid.appendChild(document.createElement('div'));
    faceGrid.appendChild(
      this.createPadButton(
        'circle',
        'Bulat (Circle)',
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2.5"><circle cx="12" cy="12" r="8"/></svg>',
        'ps-face ps-circle',
      ),
    );
    faceGrid.appendChild(document.createElement('div'));
    faceGrid.appendChild(
      this.createPadButton(
        'cross',
        'Silang (Cross)',
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.75" stroke-linecap="round"><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>',
        'ps-face ps-cross',
      ),
    );
    faceGrid.appendChild(document.createElement('div'));
    rightCluster.appendChild(faceGrid);

    const topRow = document.createElement('div');
    topRow.className = 'ps-top-row';
    topRow.appendChild(leftShoulders);
    topRow.appendChild(rightShoulders);

    const bottomRow = document.createElement('div');
    bottomRow.className = 'ps-bottom-row';
    bottomRow.appendChild(leftCluster);
    bottomRow.appendChild(centerBar);
    bottomRow.appendChild(rightCluster);

    this.root.appendChild(this.fileInput);
    this.root.appendChild(topRow);
    this.root.appendChild(bottomRow);
  }

  bindKeyboard() {
    /** @type {((e: KeyboardEvent) => void) | null} */
    this.onKeyDown = (e) => {
      if (isSyntheticEmulatorKeyEvent(e)) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const mapped = KEY_MAP[e.code];
      if (mapped) {
        e.preventDefault();
        this.setButtonState(mapped, true);
      }
    };

    /** @type {((e: KeyboardEvent) => void) | null} */
    this.onKeyUp = (e) => {
      if (isSyntheticEmulatorKeyEvent(e)) return;
      const mapped = KEY_MAP[e.code];
      if (mapped) {
        e.preventDefault();
        this.setButtonState(mapped, false);
      }
    };

    /** @type {(() => void) | null} */
    this.onBlur = () => {
      this.activePointers.clear();
      const empty = createEmptyGamepad();
      this.options.gamepadRef.current = empty;
      this.options.onButtonChange(empty);
      for (const btn of this.buttonEls.values()) {
        btn.classList.remove('is-active');
        btn.setAttribute('aria-pressed', 'false');
      }
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  destroy() {
    if (this.onKeyDown) window.removeEventListener('keydown', this.onKeyDown);
    if (this.onKeyUp) window.removeEventListener('keyup', this.onKeyUp);
    if (this.onBlur) window.removeEventListener('blur', this.onBlur);
    this.onKeyDown = null;
    this.onKeyUp = null;
    this.onBlur = null;
    this.root.remove();
  }
}
