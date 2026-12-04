import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GamepadState, NearestSeatPrompt, SeatSlot, ShellState } from '../game/types';
import type { MultiplayerContext } from '../hooks/useMultiplayer';
import { CameraController } from '../world/CameraController.js';
import { PlayerManager } from '../world/Player.js';
import { RentalRoom } from '../world/RentalRoom.js';

interface RukoScene3DProps {
  shellState: ShellState;
  mp: MultiplayerContext;
  gamepadRef: React.MutableRefObject<GamepadState>;
  mobileMoveRef: React.MutableRefObject<{ x: number; z: number }>;
  onNearestSeatChange: (prompt: NearestSeatPrompt | null) => void;
  onSitSeat: (stationId: string, slot: SeatSlot) => void;
  onScoreAudio: () => void;
}

const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export function RukoScene3D({
  shellState,
  mp,
  gamepadRef,
  mobileMoveRef,
  onNearestSeatChange,
  onSitSeat,
  onScoreAudio,
}: RukoScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const shellStateRef = useRef<ShellState>(shellState);
  shellStateRef.current = shellState;

  const mpRef = useRef<MultiplayerContext>(mp);
  mpRef.current = mp;

  const onNearestSeatRef = useRef(onNearestSeatChange);
  onNearestSeatRef.current = onNearestSeatChange;

  const onSitSeatRef = useRef(onSitSeat);
  onSitSeatRef.current = onSitSeat;

  const onScoreAudioRef = useRef(onScoreAudio);
  onScoreAudioRef.current = onScoreAudio;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161a24);
    scene.fog = new THREE.FogExp2(0x161a24, 0.024);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(7.5, 8.2, 8.8);
    camera.lookAt(0, 0.9, -0.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Instantiate the 3 modular 3D world controllers
    const rentalRoom = new RentalRoom(scene, {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      enableShadows: !isSoftwareGl,
      isSoftwareGl,
    });
    const playerManager = new PlayerManager(scene, !isSoftwareGl);
    const cameraController = new CameraController(camera);

    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const clearInputs = () => keys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);

    const onCanvasClick = (e: MouseEvent) => {
      if (shellStateRef.current !== 'playing') return;
      const curMp = mpRef.current;
      const self = curMp.selfId ? curMp.playersRef.current.get(curMp.selfId) : null;
      if (self?.seatedAt) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointer, camera);

      const hits = _raycaster.intersectObjects(rentalRoom.seatClickMeshes, false);
      if (hits.length > 0) {
        const { seatStationId, seatSlot } = hits[0].object.userData as {
          seatStationId?: string;
          seatSlot?: SeatSlot;
        };
        if (seatStationId && seatSlot) {
          onSitSeatRef.current(seatStationId, seatSlot);
        }
      }
    };
    renderer.domElement.addEventListener('click', onCanvasClick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let lastTime = performance.now();
    const startTime = lastTime;
    let lastNearestCheck = 0;
    let lastNearestKey = '';
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      const curMp = mpRef.current;
      const stations = curMp.stationsRef.current;
      const players = curMp.playersRef.current;
      const selfId = curMp.selfId;

      if (stations.length > 0) {
        rentalRoom.ensureStations(stations, curMp.emulatorRegistryRef.current);
      }
      rentalRoom.updateIdle(elapsed);

      const selfPlayer = selfId ? players.get(selfId) || null : null;

      // 1. Local Movement & Proximity Trigger
      if (shellStateRef.current === 'playing' && selfPlayer && !selfPlayer.seatedAt) {
        const nearest = playerManager.handleLocalMovement(
          selfPlayer,
          keys,
          mobileMoveRef.current,
          stations,
          dt,
          curMp.sendMove,
        );

        if (elapsed - lastNearestCheck > 0.1) {
          lastNearestCheck = elapsed;
          const key = nearest ? `${nearest.stationId}:${nearest.slot}:${nearest.occupiedBy || ''}` : 'none';
          if (key !== lastNearestKey) {
            lastNearestKey = key;
            onNearestSeatRef.current(nearest);
          }
        }
      } else if (lastNearestKey !== 'none') {
        lastNearestKey = 'none';
        onNearestSeatRef.current(null);
      }

      // 2. Sync & Animate All Avatars
      playerManager.syncAvatars(players, selfId, dt);

      // 3. Step & Render EmulatorManager -> THREE.CanvasTexture + PointLight Glow
      for (const st of stations) {
        const entry = rentalRoom.tvRigs.get(st.id);
        if (!entry) continue;

        entry.emulator.setBuiltInGame(st.gameId, st.romUrl, st.gameTitle, st.core);
        entry.powerLedMaterial.emissiveIntensity = st.isOn ? 1.8 : 0.0;
        // Screen is an unlit panel; dim it (via color) when the TV is off.
        entry.screenMaterial.color.setHex(st.isOn ? 0xffffff : 0x2b303b);
        if (entry.crtLight) {
          entry.crtLight.intensity = st.isOn ? 1.35 : 0.0;
        }

        const isLocalP1Host = Boolean(selfId && st.seats.P1.occupiedBy === selfId);
        const isUnattendedOn = st.isOn && !st.seats.P1.occupiedBy;
        const p1Input = isLocalP1Host
          ? gamepadRef.current
          : {
              up: false, down: false, left: false, right: false,
              cross: true, circle: false, square: false, triangle: false,
              l1: false, l2: false, r1: false, r2: false, start: false, select: false,
            };
        const hasP2Human = Boolean(st.seats.P2.occupiedBy);

        entry.emulator.update({
          dt,
          isOn: st.isOn,
          billingSeconds: st.billingSeconds,
          stationName: st.name,
          gameId: st.gameId,
          romUrl: st.romUrl,
          gameTitle: st.gameTitle,
          isHost: isLocalP1Host,
          isUnattendedOn,
          awaitingSelection:
            curMp.selectionRef.current.stationId === st.id && curMp.selectionRef.current.awaiting,
          p1Pad: p1Input,
          p2Pad: hasP2Human ? curMp.p2RemoteGamepadRef.current : null,
          hasP2Human,
          remoteState: curMp.remoteCrtStatesRef.current.get(st.id),
          onScore: () => {
            if (selfPlayer?.seatedAt?.stationId === st.id) {
              onScoreAudioRef.current();
            }
          },
          onBroadcastState: (state) => {
            curMp.broadcastCrtState(st.id, state);
          },
        });
      }

      // 4. Camera Isometric Follow / Seated CRT Zoom Transition
      cameraController.update(dt, elapsed, shellStateRef.current, selfPlayer, stations);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      rentalRoom.dispose();
      playerManager.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="ruko-canvas-container"
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#161a24]"
    />
  );
}
