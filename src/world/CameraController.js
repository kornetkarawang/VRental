// @ts-check
import * as THREE from 'three';

/** @typedef {import('../game/types').PlayerData} PlayerData */
/** @typedef {import('../game/types').TvStationData} TvStationData */
/** @typedef {import('../game/types').ShellState} ShellState */

const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();

export class CameraController {
  /**
   * @param {THREE.PerspectiveCamera} camera
   */
  constructor(camera) {
    this.camera = camera;
    this.currentLookAt = new THREE.Vector3(0, 0.9, -0.5);
  }

  /**
   * Smoothly animates camera between Title Pan, Isometric Avatar Follow, and Seated CRT Zoom-In.
   *
   * @param {number} dt
   * @param {number} elapsed
   * @param {ShellState} shellState
   * @param {PlayerData | null} selfPlayer
   * @param {TvStationData[]} stations
   */
  update(dt, elapsed, shellState, selfPlayer, stations) {
    if (shellState === 'title') {
      const angle = elapsed * 0.18;
      _camGoal.set(Math.sin(angle) * 10.6, 8.8, Math.cos(angle) * 10.6);
      _lookGoal.set(0, 1.0, -0.6);
      const alpha = 1 - Math.exp(-3 * dt);
      this.camera.position.lerp(_camGoal, alpha);
      this.currentLookAt.lerp(_lookGoal, alpha);
    } else if (selfPlayer?.seatedAt) {
      const st = stations.find((s) => s.id === selfPlayer.seatedAt?.stationId);
      if (st) {
        const fX = Math.sin(st.rotationY);
        const fZ = Math.cos(st.rotationY);
        const aspect = this.camera.aspect;

        // Screen center in world space (crtScreen local (0,1.17,0.205) rotated by
        // station yaw). Placing the camera on the screen's normal axis at the SAME
        // height and looking straight at the center gives a perfectly frontal,
        // symmetric view (no vertical keystone / "tilted up" perspective).
        const SCREEN_CENTER_Y = 1.17;
        const SCREEN_FWD = 0.205;
        const sx = st.position.x + fX * SCREEN_FWD;
        const sz = st.position.z + fZ * SCREEN_FWD;

        // Orientation-aware distance so the CRT game view is as large as possible
        // on phones while keeping the whole screen visible (no cropped HUD).
        let camDist;
        if (aspect < 1) {
          // Portrait: pull in so the screen fills the width; controls dock to the bottom.
          camDist = Math.min(2.0, Math.max(1.12, 1.04 / aspect));
        } else {
          // Landscape / desktop: frame the screen tall & centered, leaving side gutters
          // for the left (D-pad) and right (face) gamepad clusters.
          camDist = Math.max(0.92, 1.5 / aspect);
        }

        _camGoal.set(sx + fX * camDist, SCREEN_CENTER_Y, sz + fZ * camDist);
        _lookGoal.set(sx, SCREEN_CENTER_Y, sz);

        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 9.0, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 9.0, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 9.0, dt);

        this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _lookGoal.x, 10.0, dt);
        this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _lookGoal.y, 10.0, dt);
        this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _lookGoal.z, 10.0, dt);
      }
    } else if (selfPlayer) {
      _camGoal.set(selfPlayer.position.x + 7.8, 8.8, selfPlayer.position.z + 8.4);
      _lookGoal.set(selfPlayer.position.x, 0.85, selfPlayer.position.z - 0.3);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 5.0, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 5.0, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 5.0, dt);

      this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _lookGoal.x, 6.0, dt);
      this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _lookGoal.y, 6.0, dt);
      this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _lookGoal.z, 6.0, dt);
    }

    this.camera.lookAt(this.currentLookAt);
  }
}
