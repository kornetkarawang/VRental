// @ts-check
import * as THREE from 'three';
import { EmulatorManager } from '../emulator/EmulatorManager.js';

/** @typedef {import('../game/types').TvStationData} TvStationData */
/** @typedef {import('../game/types').SeatSlot} SeatSlot */

/**
 * @param {number} maxAnisotropy
 */
function createTileFloorTexture(maxAnisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

  ctx.fillStyle = '#d6d3cd';
  ctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const size = 512 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const even = (x + y) % 2 === 0;
      ctx.fillStyle = even ? '#e6e2da' : '#cfc9be';
      ctx.fillRect(x * size + 3, y * size + 3, size - 6, size - 6);
      ctx.fillStyle = 'rgba(120, 113, 108, 0.06)';
      ctx.fillRect(x * size + 12, y * size + 16, size - 24, size - 32);
    }
  }

  ctx.strokeStyle = '#9e978d';
  ctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * size, 0);
    ctx.lineTo(i * size, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i * size);
    ctx.lineTo(512, i * size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * @param {string} title
 * @param {string} subtitle
 * @param {string} bgColor
 * @param {string} accentColor
 */
function createPosterTexture(title, subtitle, bgColor, accentColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 300);

  ctx.fillStyle = accentColor;
  ctx.fillRect(22, 26, 212, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 62);

  ctx.lineWidth = 5;
  ctx.strokeStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(64, 155);
  ctx.lineTo(84, 190);
  ctx.moveTo(84, 155);
  ctx.lineTo(64, 190);
  ctx.stroke();

  ctx.strokeStyle = '#4ade80';
  ctx.beginPath();
  ctx.moveTo(128, 150);
  ctx.lineTo(148, 190);
  ctx.lineTo(108, 190);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(184, 172, 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(subtitle, 128, 252);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px sans-serif';
  ctx.fillText('JAGALAH KEBERSIHAN', 128, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRukoBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RENTAL PS JAYA ABADI', 256, 62);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('PS1 & GBA · Rp 3.000 / JAM · BUKA 24 JAM', 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * @param {string} label
 */
function createTagTexture(label) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

  ctx.fillStyle = 'rgba(24, 24, 27, 0.86)';
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 44, 10);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RentalRoom {
  /**
   * @param {THREE.Scene} scene
   * @param {{ maxAnisotropy: number, enableShadows: boolean, isSoftwareGl: boolean }} options
   */
  constructor(scene, options) {
    this.scene = scene;
    this.enableShadows = options.enableShadows;
    this.isSoftwareGl = options.isSoftwareGl;
    this.root = new THREE.Group();
    this.root.name = 'rental-room-root';

    this.shadowTex = createContactShadowTexture();
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });

    /** @type {Map<string, { group: THREE.Group, screenMaterial: THREE.MeshBasicMaterial, powerLedMaterial: THREE.MeshStandardMaterial, crtLight: THREE.PointLight | null, emulator: EmulatorManager }>} */
    this.tvRigs = new Map();
    /** @type {THREE.Mesh[]} */
    this.seatClickMeshes = [];
    /** @type {THREE.Group | null} */
    this.keeperGroup = null;

    this.setupLighting();
    this.buildArchitecture(options.maxAnisotropy);
    this.scene.add(this.root);
  }

  setupLighting() {
    // Nostalgic warm indoor ruko lighting (Ambient + Hemisphere + warm Key Light + cool Rim)
    const ambient = new THREE.AmbientLight(0xffe9c8, 0.28);
    this.scene.add(ambient);

    const hemiLight = new THREE.HemisphereLight(0xc7d2fe, 0x452c1a, 0.65);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe8c2, 1.45);
    keyLight.position.set(5.5, 10.5, 6.5);
    keyLight.castShadow = this.enableShadows;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 9;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.42);
    rimLight.position.set(-7, 5, -6);
    this.scene.add(rimLight);
  }

  /**
   * @param {number} maxAnisotropy
   */
  buildArchitecture(maxAnisotropy) {
    // 1. Ceramic Tile Floor
    const floorTex = createTileFloorTexture(maxAnisotropy);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(15.6, 14.4),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: floorTex,
        roughness: 0.42,
        metalness: 0.05,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = this.enableShadows;
    this.root.add(floor);

    // Rubber mat in front of Kasir counter (Y offset >= 0.02 to prevent Z-fighting)
    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.02, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }),
    );
    matMesh.position.set(0, 0.02, -4.4);
    matMesh.receiveShadow = this.enableShadows;
    this.root.add(matMesh);

    // 2. Cutaway Isometric Walls
    const wallLowerMat = new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: 0.85 });
    const wallUpperMat = new THREE.MeshStandardMaterial({ color: 0xede6db, roughness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.65 });

    /**
     * @param {number} w
     * @param {number} h
     * @param {number} d
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {THREE.Material} mat
     */
    const addWall = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.receiveShadow = this.enableShadows;
      m.castShadow = this.enableShadows;
      this.root.add(m);
    };

    // Back wall (-Z)
    addWall(15.6, 1.2, 0.25, 0, 0.6, -7.1, wallLowerMat);
    addWall(15.6, 2.4, 0.25, 0, 2.4, -7.1, wallUpperMat);
    addWall(15.6, 0.14, 0.28, 0, 1.24, -7.1, trimMat);

    // Left wall (-X)
    addWall(0.25, 1.2, 14.4, -7.7, 0.6, 0, wallLowerMat);
    addWall(0.25, 2.4, 14.4, -7.7, 2.4, 0, wallUpperMat);
    addWall(0.28, 0.14, 14.4, -7.7, 1.24, 0, trimMat);

    // Right wall (+X)
    addWall(0.25, 1.2, 14.4, 7.7, 0.6, 0, wallLowerMat);
    addWall(0.25, 2.4, 14.4, 7.7, 2.4, 0, wallUpperMat);
    addWall(0.28, 0.14, 14.4, 7.7, 1.24, 0, trimMat);

    // Front Rolling-Door Jambs (+Z)
    addWall(5.0, 1.1, 0.25, -5.2, 0.55, 7.05, wallLowerMat);
    addWall(5.0, 1.1, 0.25, 5.2, 0.55, 7.05, wallLowerMat);
    addWall(5.6, 0.03, 0.4, 0, 0.015, 7.05, new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 }));

    // 3. Ruko Banner & Retro Game Posters
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.1),
      new THREE.MeshStandardMaterial({ map: createRukoBannerTexture(), roughness: 0.4 }),
    );
    banner.position.set(0, 2.75, -6.95);
    this.root.add(banner);

    const poster1 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.35),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('TARIF', 'Rp 3.000/JAM', '#1e3a8a', '#dc2626'),
        roughness: 0.5,
      }),
    );
    poster1.position.set(-4.9, 2.2, -6.95);
    this.root.add(poster1);

    const poster2 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.35),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('TURNAMEN', 'BOLA 99', '#064e3b', '#d97706'),
        roughness: 0.5,
      }),
    );
    poster2.position.set(4.9, 2.2, -6.95);
    this.root.add(poster2);

    const posterSide = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.4),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('GELUT 98', 'TEKKEN/KOF', '#7c2d12', '#eab308'),
        roughness: 0.5,
      }),
    );
    posterSide.rotation.y = Math.PI / 2;
    posterSide.position.set(-7.55, 2.2, -1.6);
    this.root.add(posterSide);

    const posterSideRight = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.4),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('BALAP 99', 'CTR/Mario', '#1e1b4b', '#38bdf8'),
        roughness: 0.5,
      }),
    );
    posterSideRight.rotation.y = -Math.PI / 2;
    posterSideRight.position.set(7.55, 2.2, 1.6);
    this.root.add(posterSideRight);

    // 4. Kasir Counter & Abang Penjaga Rental NPC
    const kasir = this.buildKasirCounter();
    kasir.position.set(0, 0, -5.6);
    this.root.add(kasir);

    this.keeperGroup = this.buildAbangPenjaga();
    this.keeperGroup.position.set(0.15, 0, -6.2);
    this.root.add(this.keeperGroup);

    // 5. Snack Rack & Waiting Bench (front corners)
    const snack = this.buildSnackRack();
    snack.position.set(6.3, 0, 5.6);
    this.root.add(snack);

    const bench = this.buildWaitingBench();
    bench.position.set(-6.3, 0, 5.6);
    this.root.add(bench);
  }

  buildKasirCounter() {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.78 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.15 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.15,
      transparent: true,
      opacity: 0.42,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.92, 0.85), woodMat);
    base.position.y = 0.46;
    base.castShadow = this.enableShadows;
    base.receiveShadow = this.enableShadows;
    g.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.08, 0.95), topMat);
    top.position.y = 0.96;
    top.castShadow = this.enableShadows;
    g.add(top);

    const vitrine = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.55), glassMat);
    vitrine.position.set(-0.78, 1.21, 0.05);
    g.add(vitrine);

    const monitorBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.46, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.65 }),
    );
    monitorBody.position.set(0.75, 1.23, 0);
    g.add(monitorBody);

    const monitorScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x1e40af, emissive: 0x1d4ed8, emissiveIntensity: 0.55 }),
    );
    monitorScreen.position.set(0.75, 1.24, 0.22);
    g.add(monitorScreen);

    [-1.02, -0.55].forEach((xPos, idx) => {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.3, 12),
        new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xfef3c7 : 0xfde68a, roughness: 0.35 }),
      );
      jar.position.set(xPos, 1.15, 0.05);
      g.add(jar);

      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xef4444 : 0x2563eb, roughness: 0.4 }),
      );
      lid.position.set(xPos, 1.32, 0.05);
      g.add(lid);
    });

    return g;
  }

  buildAbangPenjaga() {
    const npc = new THREE.Group();
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b88a, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.54, 0.2), pantsMat);
    legs.position.y = 0.27;
    npc.add(legs);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.25), vestMat);
    torso.position.y = 0.82;
    torso.castShadow = this.enableShadows;
    npc.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
    head.position.y = 1.25;
    npc.add(head);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.1, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 }),
    );
    cap.position.set(0, 1.42, 0.02);
    npc.add(cap);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.2), hairMat);
    hair.position.set(0, 1.35, -0.08);
    npc.add(hair);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: createTagTexture('Bang Kasir'), transparent: true }),
    );
    sprite.position.set(0, 1.78, 0);
    sprite.scale.set(1.1, 0.28, 1);
    npc.add(sprite);

    return npc;
  }

  buildSnackRack() {
    const g = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.45, 0.55), metalMat);
    frame.position.y = 0.725;
    frame.castShadow = this.enableShadows;
    g.add(frame);

    [0.35, 0.78, 1.2].forEach((y, i) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.58), shelfMat);
      shelf.position.y = y;
      g.add(shelf);

      const itemColor = [0xef4444, 0xf59e0b, 0x10b981][i];
      for (let k = -1; k <= 1; k++) {
        const pack = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.28, 0.16),
          new THREE.MeshStandardMaterial({ color: itemColor, roughness: 0.45 }),
        );
        pack.position.set(k * 0.34, y + 0.16, 0.08);
        g.add(pack);
      }
    });

    return g;
  }

  buildWaitingBench() {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 });

    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.55), woodMat);
    plank.position.y = 0.44;
    plank.castShadow = this.enableShadows;
    g.add(plank);

    [-0.72, 0.72].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.48), legMat);
      leg.position.set(x, 0.21, 0);
      g.add(leg);
    });

    return g;
  }

  /**
   * @param {number} colorHex
   */
  buildPlasticChair(colorHex) {
    const chair = new THREE.Group();
    const plasticMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.38,
      metalness: 0.05,
    });

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    chair.add(shadow);

    const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), plasticMat);
    seatPan.position.set(0, 0.44, 0);
    seatPan.castShadow = this.enableShadows;
    chair.add(seatPan);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.05), plasticMat);
    backrest.position.set(0, 0.68, -0.2);
    backrest.rotation.x = -0.1;
    backrest.castShadow = this.enableShadows;
    chair.add(backrest);

    /** @type {[number, number][]} */
    const legPositions = [
      [-0.18, -0.17],
      [0.18, -0.17],
      [-0.18, 0.17],
      [0.18, 0.17],
    ];
    for (const [lx, lz] of legPositions) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.44, 8), plasticMat);
      leg.position.set(lx, 0.22, lz);
      chair.add(leg);
    }

    return chair;
  }

  /**
   * @param {TvStationData[]} stationsList
   * @param {Map<string, EmulatorManager>} emulatorRegistry
   */
  ensureStations(stationsList, emulatorRegistry) {
    for (const station of stationsList) {
      if (this.tvRigs.has(station.id)) continue;

      const emulator = new EmulatorManager(station.id, station.gameId, {
        romUrl: station.romUrl,
        biosUrl: station.biosUrl,
        gameTitle: station.gameTitle,
      });
      const tex = emulator.texture;

      const root = new THREE.Group();
      root.position.set(station.position.x, 0, station.position.z);

      const tvUnit = new THREE.Group();
      tvUnit.rotation.y = station.rotationY;
      root.add(tvUnit);

      const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.78 });
      const darkPlasticMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.55 });
      const trimPlasticMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.4 });
      const psGreyMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 });

      // TV Wooden Rack
      const cabTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.76), woodMat);
      cabTop.position.set(0, 0.74, 0);
      cabTop.castShadow = this.enableShadows;
      cabTop.receiveShadow = this.enableShadows;
      tvUnit.add(cabTop);

      const cabShelf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.68), woodMat);
      cabShelf.position.set(0, 0.38, 0);
      tvUnit.add(cabShelf);

      [-0.54, 0.54].forEach((x) => {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.72), woodMat);
        side.position.set(x, 0.37, 0);
        side.castShadow = this.enableShadows;
        tvUnit.add(side);
      });

      // PlayStation 1 + GBA Handheld on shelf
      const psBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.32), psGreyMat);
      psBody.position.set(-0.1, 0.44, 0.14);
      tvUnit.add(psBody);

      const psLid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35 }),
      );
      psLid.position.set(-0.1, 0.48, 0.14);
      tvUnit.add(psLid);

      const gbaBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.04, 0.11),
        new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.45 }),
      );
      gbaBody.position.set(0.3, 0.425, 0.16);
      tvUnit.add(gbaBody);

      const powerLedMaterial = new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x22c55e,
        emissiveIntensity: 0.0,
      });
      const psLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.02), powerLedMaterial);
      psLed.position.set(-0.24, 0.46, 0.3);
      tvUnit.add(psLed);

      // CRT TV Housing + Tube + Screen
      const crtFront = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.76, 0.28), darkPlasticMat);
      crtFront.position.set(0, 1.16, 0.06);
      crtFront.castShadow = this.enableShadows;
      tvUnit.add(crtFront);

      const crtRear = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.36), trimPlasticMat);
      crtRear.position.set(0, 1.15, -0.22);
      crtRear.castShadow = this.enableShadows;
      tvUnit.add(crtRear);

      const crtStand = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.44), trimPlasticMat);
      crtStand.position.set(0, 0.79, 0.02);
      tvUnit.add(crtStand);

      // Self-lit CRT panel: unlit (MeshBasicMaterial) so there is NO specular/IBL
      // reflection and no tone-mapping wash -> crisp, glare-free, easy on the eyes.
      const screenMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: tex,
        toneMapped: false,
      });
      const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.56), screenMaterial);
      crtScreen.position.set(0, 1.17, 0.205);
      tvUnit.add(crtScreen);

      /** @type {THREE.PointLight | null} */
      let crtLight = null;
      if (!this.isSoftwareGl) {
        crtLight = new THREE.PointLight(0x60a5fa, 0.0, 4.0, 2);
        crtLight.position.set(0, 1.18, 0.58);
        tvUnit.add(crtLight);
      }

      // 2 Plastic Chairs (P1 & P2)
      /** @type {SeatSlot[]} */
      const slots = ['P1', 'P2'];
      for (const slot of slots) {
        const seat = station.seats[slot];
        const chairColor = slot === 'P1' ? 0x1d4ed8 : 0xb91c1c;
        const chair = this.buildPlasticChair(chairColor);
        chair.position.set(
          seat.position.x - station.position.x,
          0,
          seat.position.z - station.position.z,
        );
        chair.rotation.y = seat.rotationY;
        root.add(chair);

        const hitMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.95, 0.68),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitMesh.position.copy(chair.position).add(new THREE.Vector3(0, 0.48, 0));
        hitMesh.userData = {
          seatStationId: station.id,
          seatSlot: slot,
        };
        root.add(hitMesh);
        this.seatClickMeshes.push(hitMesh);
      }

      this.root.add(root);
      this.tvRigs.set(station.id, {
        group: root,
        screenMaterial,
        powerLedMaterial,
        crtLight,
        emulator,
      });
      emulatorRegistry.set(station.id, emulator);
    }
  }

  /**
   * @param {number} elapsed
   */
  updateIdle(elapsed) {
    if (this.keeperGroup) {
      this.keeperGroup.position.y = Math.sin(elapsed * 2.1) * 0.025;
      this.keeperGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.18;
    }
  }

  dispose() {
    this.shadowTex.dispose();
    this.shadowMat.dispose();
    for (const entry of this.tvRigs.values()) {
      entry.emulator.dispose();
    }
    this.tvRigs.clear();
  }
}
