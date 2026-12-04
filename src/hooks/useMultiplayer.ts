import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { EmulatorManager } from '../emulator/EmulatorManager.js';
import type { CrtSerializableState } from '../game/crtGame';
import type { GameCatalogItem, GamepadState, PlayerData, SeatSlot, TvStationData } from '../game/types';
import { createEmptyGamepad } from '../game/types';

export interface MultiplayerContext {
  connected: boolean;
  selfId: string | null;
  selfPlayer: PlayerData | null;
  stations: TvStationData[];
  games: GameCatalogItem[];
  onlineCount: number;
  webrtcStatus: 'idle' | 'connecting' | 'connected' | 'relay';
  playersRef: React.MutableRefObject<Map<string, PlayerData>>;
  stationsRef: React.MutableRefObject<TvStationData[]>;
  p2RemoteGamepadRef: React.MutableRefObject<GamepadState>;
  remoteCrtStatesRef: React.MutableRefObject<Map<string, CrtSerializableState>>;
  emulatorRegistryRef: React.MutableRefObject<Map<string, EmulatorManager>>;
  joinRoom: (name: string) => void;
  sendMove: (position: { x: number; y: number; z: number }, rotationY: number, isMoving: boolean) => void;
  sitAtSeat: (stationId: string, slot: SeatSlot) => void;
  leaveCurrentSeat: () => void;
  toggleTv: (stationId: string, isOn?: boolean) => void;
  addBillingMinutes: (stationId: string, minutes?: number) => void;
  selectGame: (stationId: string, gameId: string) => void;
  loadRomForStation: (stationId: string, file: File) => Promise<{ name: string; core: string } | null>;
  sendP2Gamepad: (stationId: string, gamepad: GamepadState) => void;
  broadcastCrtState: (stationId: string, state: CrtSerializableState) => void;
  refreshGames: () => void;
  selectionRef: React.MutableRefObject<{ stationId: string | null; awaiting: boolean }>;
  startSelecting: (stationId: string) => void;
  confirmSelection: (stationId: string, gameId: string) => void;
}

const DEFAULT_ICE: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function useMultiplayer(): MultiplayerContext {
  const socketRef = useRef<Socket | null>(null);
  const selfIdRef = useRef<string | null>(null);
  const playersRef = useRef<Map<string, PlayerData>>(new Map());
  const stationsRef = useRef<TvStationData[]>([]);
  const p2RemoteGamepadRef = useRef<GamepadState>(createEmptyGamepad());
  const remoteCrtStatesRef = useRef<Map<string, CrtSerializableState>>(new Map());
  const emulatorRegistryRef = useRef<Map<string, EmulatorManager>>(new Map());
  const selectionRef = useRef<{ stationId: string | null; awaiting: boolean }>({ stationId: null, awaiting: false });

  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const pendingJoinNameRef = useRef<string | null>(null);
  const iceConfigRef = useRef<RTCConfiguration>(DEFAULT_ICE);

  const [connected, setConnected] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [selfPlayer, setSelfPlayer] = useState<PlayerData | null>(null);
  const [stations, setStations] = useState<TvStationData[]>([]);
  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [webrtcStatus, setWebrtcStatus] = useState<'idle' | 'connecting' | 'connected' | 'relay'>('idle');

  const closeAllPeers = useCallback(() => {
    if (dataChannelRef.current) {
      dataChannelRef.current.close();
      dataChannelRef.current = null;
    }
    for (const pc of peerConnsRef.current.values()) {
      pc.close();
    }
    peerConnsRef.current.clear();
    for (const emu of emulatorRegistryRef.current.values()) {
      emu.clearRemoteVideoStream();
    }
    setWebrtcStatus('idle');
  }, []);

  const syncSelfFromMap = useCallback(() => {
    if (!selfIdRef.current) return;
    const p = playersRef.current.get(selfIdRef.current) || null;
    setSelfPlayer(p ? { ...p } : null);
    setOnlineCount(playersRef.current.size);
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    // Load WebRTC ICE servers (STUN + optional short-lived TURN credentials).
    // Refresh periodically so ephemeral TURN creds never expire mid-session.
    let iceTimer: number | undefined;
    const loadIce = async () => {
      try {
        const res = await fetch('/api/webrtc-config');
        if (!res.ok) return;
        const cfg = (await res.json()) as { iceServers?: RTCIceServer[] };
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          iceConfigRef.current = { iceServers: cfg.iceServers };
        }
      } catch {
        // keep STUN-only default if the endpoint is unreachable
      }
    };
    loadIce();
    iceTimer = window.setInterval(loadIce, 25 * 60 * 1000);

    const applySnapshot = (data: {
      selfId?: string;
      players: PlayerData[];
      stations: TvStationData[];
      games?: GameCatalogItem[];
    }) => {
      if (data.selfId) {
        selfIdRef.current = data.selfId;
        setSelfId(data.selfId);
      }
      playersRef.current.clear();
      for (const p of data.players) {
        playersRef.current.set(p.id, p);
      }
      stationsRef.current = data.stations;
      setStations(data.stations);
      if (data.games) setGames(data.games);
      syncSelfFromMap();
    };

    const createHostOffer = async (targetId: string, stationId: string, withDataChannel: boolean) => {
      if (typeof RTCPeerConnection === 'undefined') {
        setWebrtcStatus('relay');
        return;
      }
      try {
        const existing = peerConnsRef.current.get(targetId);
        if (existing) existing.close();

        setWebrtcStatus('connecting');
        const pc = new RTCPeerConnection(iceConfigRef.current);
        peerConnsRef.current.set(targetId, pc);

        if (withDataChannel) {
          const dc = pc.createDataChannel('gamepad-input', { ordered: false, maxRetransmits: 0 });
          dataChannelRef.current = dc;
          dc.onopen = () => setWebrtcStatus('connected');
          dc.onmessage = (evt) => {
            try {
              const parsed = JSON.parse(evt.data);
              if (parsed?.gamepad) {
                p2RemoteGamepadRef.current = parsed.gamepad;
              }
            } catch {
              // ignore malformed payload
            }
          };
        }

        // Attach 30fps CRT canvas stream track for P2 & spectators
        const emu = emulatorRegistryRef.current.get(stationId);
        const stream = emu?.getOrCreateCaptureStream();
        if (stream) {
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        }

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit('webrtc:ice-candidate', {
              targetId,
              stationId,
              candidate: e.candidate,
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', {
          targetId,
          stationId,
          sdp: pc.localDescription,
        });
      } catch {
        setWebrtcStatus('relay');
      }
    };

    socket.on('connect', () => {
      setConnected(true);
      selfIdRef.current = socket.id || null;
      setSelfId(socket.id || null);
      if (pendingJoinNameRef.current) {
        socket.emit('player:join', { name: pendingJoinNameRef.current });
        pendingJoinNameRef.current = null;
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
      closeAllPeers();
    });

    socket.on('room:init', applySnapshot);
    socket.on('room:joined', applySnapshot);

    socket.on('player:joined', ({ player }: { player: PlayerData }) => {
      if (!playersRef.current.has(player.id)) {
        playersRef.current.set(player.id, player);
        setOnlineCount(playersRef.current.size);
      }
    });

    socket.on('player:moved', ({ id, position, rotationY, isMoving }: {
      id: string;
      position: { x: number; y: number; z: number };
      rotationY: number;
      isMoving: boolean;
    }) => {
      const p = playersRef.current.get(id);
      if (p) {
        p.position = position;
        p.rotationY = rotationY;
        p.isMoving = isMoving;
      }
    });

    socket.on('player:left', ({ id }: { id: string }) => {
      playersRef.current.delete(id);
      const pc = peerConnsRef.current.get(id);
      if (pc) {
        pc.close();
        peerConnsRef.current.delete(id);
      }
      setOnlineCount(playersRef.current.size);
    });

    socket.on('player:seated', ({ playerId, stationId, slot, position, rotationY }: {
      playerId: string;
      stationId: string;
      slot: SeatSlot;
      position: { x: number; y: number; z: number };
      rotationY: number;
    }) => {
      const p = playersRef.current.get(playerId);
      if (p) {
        p.seatedAt = { stationId, slot };
        p.position = position;
        p.rotationY = rotationY;
        p.isMoving = false;
      }
      if (playerId === selfIdRef.current) {
        syncSelfFromMap();
      }
    });

    socket.on('player:stood', ({ playerId, position }: {
      playerId: string;
      position: { x: number; y: number; z: number };
    }) => {
      const p = playersRef.current.get(playerId);
      if (p) {
        p.seatedAt = null;
        p.position = position;
        p.isMoving = false;
      }
      if (playerId === selfIdRef.current) {
        closeAllPeers();
        syncSelfFromMap();
      }
    });

    socket.on('tv:updated', ({ station }: { station: TvStationData }) => {
      const next = stationsRef.current.map((s) => (s.id === station.id ? station : s));
      stationsRef.current = next;
      setStations(next);
    });

    socket.on('billing:tick', ({ updates }: { updates: Array<{ id: string; billingSeconds: number; isOn: boolean }> }) => {
      const updateMap = new Map(updates.map((u) => [u.id, u]));
      const next = stationsRef.current.map((s) => {
        const u = updateMap.get(s.id);
        return u ? { ...s, billingSeconds: u.billingSeconds, isOn: u.isOn } : s;
      });
      stationsRef.current = next;
      setStations(next);
    });

    socket.on('input:p2-gamepad', ({ gamepad }: { gamepad: GamepadState }) => {
      p2RemoteGamepadRef.current = gamepad;
    });

    socket.on('tv:game-state', ({ stationId, gameState }: { stationId: string; gameState: CrtSerializableState }) => {
      remoteCrtStatesRef.current.set(stationId, gameState);
    });

    socket.on('games:updated', ({ games }: { games: GameCatalogItem[] }) => {
      if (Array.isArray(games)) setGames(games);
    });

    // WebRTC Signaling: P1 Host initiates PeerConnection + DataChannel + 30fps CRT video stream
    socket.on('webrtc:session-ready', async ({ stationId, role, peerId }: {
      stationId: string;
      role: 'host' | 'client';
      peerId: string;
    }) => {
      if (role === 'host') {
        await createHostOffer(peerId, stationId, true);
      } else {
        setWebrtcStatus('connecting');
      }
    });

    // Spectator requests live CRT video stream from P1 Host
    socket.on('webrtc:request-stream', async ({ spectatorId, stationId }: {
      spectatorId: string;
      stationId: string;
    }) => {
      await createHostOffer(spectatorId, stationId, false);
    });

    socket.on('webrtc:offer', async ({ fromId, stationId, sdp }: {
      fromId: string;
      stationId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (typeof RTCPeerConnection === 'undefined') return;
      try {
        const existing = peerConnsRef.current.get(fromId);
        if (existing) existing.close();

        setWebrtcStatus('connecting');
        const pc = new RTCPeerConnection(iceConfigRef.current);
        peerConnsRef.current.set(fromId, pc);

        pc.ondatachannel = (event) => {
          dataChannelRef.current = event.channel;
          event.channel.onopen = () => setWebrtcStatus('connected');
        };

        pc.ontrack = (event) => {
          const stream = event.streams?.[0];
          const emu = emulatorRegistryRef.current.get(stationId);
          if (stream && emu) {
            emu.attachRemoteVideoStream(stream);
            setWebrtcStatus('connected');
          }
        };

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit('webrtc:ice-candidate', {
              targetId: fromId,
              stationId,
              candidate: e.candidate,
            });
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', {
          targetId: fromId,
          stationId,
          sdp: pc.localDescription,
        });
      } catch {
        setWebrtcStatus('relay');
      }
    });

    socket.on('webrtc:answer', async ({ fromId, sdp }: { fromId: string; sdp: RTCSessionDescriptionInit }) => {
      const pc = peerConnsRef.current.get(fromId);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(() => {});
      }
    });

    socket.on('webrtc:ice-candidate', async ({ fromId, candidate }: { fromId: string; candidate: RTCIceCandidateInit }) => {
      const pc = peerConnsRef.current.get(fromId);
      if (pc) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      }
    });

    return () => {
      if (iceTimer) window.clearInterval(iceTimer);
      closeAllPeers();
      socket.disconnect();
    };
  }, [closeAllPeers, syncSelfFromMap]);

  const joinRoom = useCallback((name: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('player:join', { name });
    } else {
      pendingJoinNameRef.current = name;
    }
  }, []);

  const lastMoveEmitRef = useRef(0);
  const sendMove = useCallback(
    (position: { x: number; y: number; z: number }, rotationY: number, isMoving: boolean) => {
      const self = selfIdRef.current ? playersRef.current.get(selfIdRef.current) : null;
      if (self) {
        self.position = position;
        self.rotationY = rotationY;
        self.isMoving = isMoving;
      }
      const now = performance.now();
      if (now - lastMoveEmitRef.current > 45 || !isMoving) {
        lastMoveEmitRef.current = now;
        socketRef.current?.emit('player:move', { position, rotationY, isMoving });
      }
    },
    [],
  );

  const sitAtSeat = useCallback((stationId: string, slot: SeatSlot) => {
    socketRef.current?.emit('seat:sit', { stationId, slot });
  }, []);

  const leaveCurrentSeat = useCallback(() => {
    socketRef.current?.emit('seat:leave');
    closeAllPeers();
  }, [closeAllPeers]);

  const toggleTv = useCallback((stationId: string, isOn?: boolean) => {
    socketRef.current?.emit('tv:toggle', { stationId, isOn });
  }, []);

  const addBillingMinutes = useCallback((stationId: string, minutes = 15) => {
    socketRef.current?.emit('tv:addTime', { stationId, seconds: minutes * 60 });
  }, []);

  const selectGame = useCallback((stationId: string, gameId: string) => {
    const emu = emulatorRegistryRef.current.get(stationId);
    emu?.ejectRom();
    socketRef.current?.emit('tv:selectGame', { stationId, gameId });
  }, []);

  const loadRomForStation = useCallback(async (stationId: string, file: File) => {
    const emu = emulatorRegistryRef.current.get(stationId);
    if (!emu) return null;
    return emu.loadRom(file);
  }, []);

  const sendP2Gamepad = useCallback((stationId: string, gamepad: GamepadState) => {
    if (dataChannelRef.current && dataChannelRef.current.readyState === 'open') {
      dataChannelRef.current.send(JSON.stringify({ stationId, gamepad }));
    } else {
      socketRef.current?.emit('input:p2-gamepad', { stationId, gamepad });
    }
  }, []);

  const lastCrtEmitRef = useRef(0);
  const broadcastCrtState = useCallback((stationId: string, state: CrtSerializableState) => {
    const now = performance.now();
    if (now - lastCrtEmitRef.current > 65) {
      lastCrtEmitRef.current = now;
      socketRef.current?.emit('tv:game-state', { stationId, gameState: state });
    }
  }, []);

  const refreshGames = useCallback(() => {
    socketRef.current?.emit('games:refresh');
  }, []);

  // Enter the game-selection menu for a station (emulator stays stopped until chosen).
  const startSelecting = useCallback((stationId: string) => {
    selectionRef.current = { stationId, awaiting: true };
  }, []);

  // Choose a game: set it on the station and clear awaiting so the emulator boots.
  const confirmSelection = useCallback((stationId: string, gameId: string) => {
    socketRef.current?.emit('tv:selectGame', { stationId, gameId });
    selectionRef.current = { stationId, awaiting: false };
  }, []);

  return {
    connected,
    selfId,
    selfPlayer,
    stations,
    games,
    onlineCount,
    webrtcStatus,
    playersRef,
    stationsRef,
    p2RemoteGamepadRef,
    remoteCrtStatesRef,
    emulatorRegistryRef,
    joinRoom,
    sendMove,
    sitAtSeat,
    leaveCurrentSeat,
    toggleTv,
    addBillingMinutes,
    selectGame,
    loadRomForStation,
    sendP2Gamepad,
    broadcastCrtState,
    refreshGames,
    selectionRef,
    startSelecting,
    confirmSelection,
  };
}
