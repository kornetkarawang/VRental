// @ts-check
import * as THREE from 'three';
import { findNearestInteractableSeat, getStaticColliders, resolvePlayerMovement } from '../game/roomLayout';

/** @typedef {import('../game/types').PlayerData} PlayerData */
/** @typedef {import('../game/types').TvStationData} TvStationData */
/** @typedef {import('../game/types').NearestSeatPrompt} NearestSeatPrompt */

/**
 * @param {string} name
 */
function createNameplateTexture(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));

  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 232, 44, 10);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 128, 33);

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

export class PlayerManager {
  /**
   * @param {THREE.Scene} scene
   * @param {boolean} enableShadows
   */
  constructor(scene, enableShadows) {
    this.scene = scene;
    this.enableShadows = enableShadows;
    this.shadowTex = createContactShadowTexture();
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    /** @type {Map<string, { group: THREE.Group, bodyPivot: THREE.Group, leftLeg: THREE.Group, rightLeg: THREE.Group, leftArm: THREE.Group, rightArm: THREE.Group, nameplate: THREE.Sprite, walkPhase: number }>} */
    this.rigs = new Map();
  }

  /**
   * @param {string} name
   * @param {string} shirtColorHex
   */
  createAvatarRig(name, shirtColorHex) {
    const root = new THREE.Group();

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    root.add(shadow);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColorHex, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.24), shirtMat);
    torso.position.y = 0.82;
    torso.castShadow = this.enableShadows;
    bodyPivot.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
    head.position.y = 1.25;
    head.castShadow = this.enableShadows;
    bodyPivot.add(head);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.34), hairMat);
    hair.position.set(0, 1.4, -0.01);
    bodyPivot.add(hair);

    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
    [-0.07, 0.07].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.02), eyeMat);
      eye.position.set(ex, 1.26, 0.16);
      bodyPivot.add(eye);
    });

    /**
     * @param {-1 | 1} side
     */
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.28, 1.02, 0);
      const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), skinMat);
      armMesh.position.y = -0.18;
      armMesh.castShadow = this.enableShadows;
      pivot.add(armMesh);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), shirtMat);
      sleeve.position.y = -0.05;
      pivot.add(sleeve);
      bodyPivot.add(pivot);
      return pivot;
    };

    /**
     * @param {-1 | 1} side
     */
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.11, 0.56, 0);
      const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.16), jeansMat);
      legMesh.position.y = -0.24;
      legMesh.castShadow = this.enableShadows;
      pivot.add(legMesh);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.22), shoeMat);
      shoe.position.set(0, -0.51, 0.03);
      pivot.add(shoe);
      bodyPivot.add(pivot);
      return pivot;
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    const nameplate = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createNameplateTexture(name),
        transparent: true,
        depthTest: true,
      }),
    );
    nameplate.position.set(0, 1.75, 0);
    nameplate.scale.set(1.15, 0.29, 1);
    root.add(nameplate);

    return {
      group: root,
      bodyPivot,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      nameplate,
      walkPhase: 0,
    };
  }

  /**
   * Computes local movement from WASD/Arrow keys AND Virtual Joystick input,
   * updates server sync callback, and returns nearest empty/interactable seat prompt.
   *
   * @param {PlayerData} selfPlayer
   * @param {Set<string>} keys
   * @param {{ x: number, z: number }} joystickVec
   * @param {TvStationData[]} stations
   * @param {number} dt
   * @param {(pos: { x: number, y: number, z: number }, rotY: number, isMoving: boolean) => void} sendMove
   * @returns {NearestSeatPrompt | null}
   */
  handleLocalMovement(selfPlayer, keys, joystickVec, stations, dt, sendMove) {
    if (selfPlayer.seatedAt) {
      return null;
    }

    let screenX = joystickVec.x;
    let screenY = joystickVec.z;

    if (keys.has('KeyW') || keys.has('ArrowUp')) screenY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) screenY += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) screenX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) screenX += 1;

    // Rotate screen-space vector by +45 degrees to align with isometric camera
    let mx = 0;
    let mz = 0;
    if (Math.hypot(screenX, screenY) > 0.05) {
      mx = screenX * 0.707 + screenY * 0.707;
      mz = -screenX * 0.707 + screenY * 0.707;
    }

    const colliders = getStaticColliders(stations);
    const moveRes = resolvePlayerMovement(selfPlayer.position, mx, mz, dt, colliders);
    if (moveRes.isMoving) {
      const rot = moveRes.rotationY !== null ? moveRes.rotationY : selfPlayer.rotationY;
      sendMove(moveRes.position, rot, true);
    } else if (selfPlayer.isMoving) {
      sendMove(selfPlayer.position, selfPlayer.rotationY, false);
    }

    return findNearestInteractableSeat(selfPlayer.position, stations);
  }

  /**
   * Syncs all local and remote player 3D avatars and animates walking / sitting poses.
   * @param {Map<string, PlayerData>} players
   * @param {string | null} selfId
   * @param {number} dt
   */
  syncAvatars(players, selfId, dt) {
    const seenIds = new Set();

    for (const [id, p] of players.entries()) {
      seenIds.add(id);
      let rig = this.rigs.get(id);
      if (!rig) {
        rig = this.createAvatarRig(p.name, p.color);
        rig.group.position.set(p.position.x, 0, p.position.z);
        rig.group.rotation.y = p.rotationY;
        this.scene.add(rig.group);
        this.rigs.set(id, rig);
      }

      const isSelf = id === selfId;
      const isSitting = Boolean(p.seatedAt);
      rig.nameplate.visible = !(isSelf && isSitting);

      if (isSitting) {
        rig.group.position.set(p.position.x, 0, p.position.z);
        rig.group.rotation.y = p.rotationY;
        rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.14, 14, dt);
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -Math.PI / 2.2, 14, dt);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -Math.PI / 2.2, 14, dt);
        rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.95, 14, dt);
        rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.95, 14, dt);
      } else {
        if (isSelf) {
          rig.group.position.set(p.position.x, 0, p.position.z);
          rig.group.rotation.y = p.rotationY;
        } else {
          rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, p.position.x, 12, dt);
          rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, p.position.z, 12, dt);
          rig.group.rotation.y = p.rotationY;
        }

        rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 14, dt);
        if (p.isMoving) {
          rig.walkPhase += dt * 11;
          const swing = Math.sin(rig.walkPhase) * 0.62;
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
          rig.leftArm.rotation.x = -swing * 0.75;
          rig.rightArm.rotation.x = swing * 0.75;
        } else {
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 12, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 12, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 12, dt);
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, 0, 12, dt);
        }
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!seenIds.has(id)) {
        this.scene.remove(rig.group);
        this.rigs.delete(id);
      }
    }
  }

  dispose() {
    this.shadowTex.dispose();
    this.shadowMat.dispose();
    this.rigs.clear();
  }
}
