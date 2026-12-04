import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Monitor, Pause, Play, Plus, Power, RotateCw, Server, Upload, Users, Volume2, VolumeX } from 'lucide-react';
import { RukoScene3D } from './components/RukoScene3D';
import { RomAdminModal } from './components/RomAdminModal';
import { VirtualControllerOverlay } from './components/VirtualControllerOverlay';
import { VirtualJoystick } from './components/VirtualJoystick';
import { VpsDeployModal } from './components/VpsDeployModal';
import { soundEngine } from './game/audio';
import { formatBillingTimer } from './game/roomLayout';
import type { GamepadState, NearestSeatPrompt, SeatSlot, ShellState } from './game/types';
import { createEmptyGamepad } from './game/types';
import { useMultiplayer } from './hooks/useMultiplayer';

export default function App() {
  const mp = useMultiplayer();
  const [shellState, setShellState] = useState<ShellState>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('autostart') === '1'
        ? 'playing'
        : 'title';
    }
    return 'title';
  });
  const [nickname, setNickname] = useState('AnakRuko');
  const [muted, setMuted] = useState(false);
  const [nearestSeat, setNearestSeat] = useState<NearestSeatPrompt | null>(null);
  const [showStationsDrawer, setShowStationsDrawer] = useState(false);
  const [showVpsModal, setShowVpsModal] = useState(false);
  const [showRomAdmin, setShowRomAdmin] = useState(false);
  const [gameMenuOpen, setGameMenuOpen] = useState(false);
  const seatedKeyRef = useRef<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [rotateBannerDismissed, setRotateBannerDismissed] = useState(false);

  const gamepadRef = useRef<GamepadState>(createEmptyGamepad());
  const mobileMoveRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const autostartDoneRef = useRef(false);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  const showNotice = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleStart = useCallback(() => {
    const clean = nickname.trim() || 'AnakRuko';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    mp.joinRoom(clean);
    setShellState('playing');
    soundEngine.playPsStartup();
  }, [mp, nickname]);

  // Support ?autostart=1 immediately on mount
  useEffect(() => {
    if (autostartDoneRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      autostartDoneRef.current = true;
      mp.joinRoom('AnakRuko');
    }
  }, [mp]);

  const handleSitSeat = useCallback(
    (stationId: string, slot: SeatSlot) => {
      const station = mp.stations.find((s) => s.id === stationId);
      if (!station) return;
      if (station.seats[slot].occupiedBy && station.seats[slot].occupiedBy !== mp.selfId) {
        // Try other slot automatically if clicked occupied seat
        const alt: SeatSlot = slot === 'P1' ? 'P2' : 'P1';
        if (!station.seats[alt].occupiedBy) {
          mp.sitAtSeat(stationId, alt);
          soundEngine.playSeatClick(true);
          if (!station.isOn) soundEngine.playPsStartup();
          setShowStationsDrawer(false);
          return;
        }
        showNotice(`${station.name} sedang penuh (P1 & P2 terisi)`);
        return;
      }
      mp.sitAtSeat(stationId, slot);
      soundEngine.playSeatClick(true);
      if (!station.isOn) soundEngine.playPsStartup();
      setShowStationsDrawer(false);
    },
    [mp, showNotice],
  );

  const handleStandUp = useCallback(() => {
    mp.leaveCurrentSeat();
    soundEngine.playSeatClick(false);
    gamepadRef.current = createEmptyGamepad();
  }, [mp]);

  const handleLoadRom = useCallback(
    async (stationId: string, file: File) => {
      const res = await mp.loadRomForStation(stationId, file);
      if (res) {
        soundEngine.playPsStartup();
        showNotice(`ROM dimuat (${res.core.toUpperCase()}): ${res.name}`);
      }
    },
    [mp, showNotice],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts for Title Start, Sit [E], Stand/Pause [Esc/P], Mute [M]
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (shellState === 'title' && e.key === 'Enter') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (shellState === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }

      if (e.code === 'KeyP') {
        setShellState((s) => (s === 'playing' ? 'paused' : 'playing'));
        return;
      }

      if (e.code === 'Escape') {
        if (showRomAdmin) {
          setShowRomAdmin(false);
          return;
        }
        if (showVpsModal) {
          setShowVpsModal(false);
          return;
        }
        if (mp.selfPlayer?.seatedAt) {
          handleStandUp();
        } else {
          setShellState((s) => (s === 'playing' ? 'paused' : 'playing'));
        }
        return;
      }

      if (e.code === 'KeyE' && shellState === 'playing' && !mp.selfPlayer?.seatedAt && nearestSeat) {
        handleSitSeat(nearestSeat.stationId, nearestSeat.slot);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shellState, handleStart, toggleMute, showVpsModal, showRomAdmin, mp.selfPlayer, nearestSeat, handleStandUp, handleSitSeat]);

  const activeStation = useMemo(() => {
    if (!mp.selfPlayer?.seatedAt) return null;
    return mp.stations.find((s) => s.id === mp.selfPlayer?.seatedAt?.stationId) || null;
  }, [mp.selfPlayer, mp.stations]);

  const seatedSlot = mp.selfPlayer?.seatedAt?.slot || null;

  // When a player newly sits as P1 (host), open the game-selection menu first.
  // The emulator only boots after a game is chosen (see EmulatorManager).
  useEffect(() => {
    const seated = mp.selfPlayer?.seatedAt;
    if (seated) {
      const key = `${seated.stationId}:${seated.slot}`;
      if (key !== seatedKeyRef.current) {
        seatedKeyRef.current = key;
        if (seated.slot === 'P1') {
          mp.startSelecting(seated.stationId);
          setGameMenuOpen(true);
        } else {
          setGameMenuOpen(false);
        }
      }
    } else {
      seatedKeyRef.current = null;
      setGameMenuOpen(false);
    }
  }, [mp]);

  const handlePickGame = useCallback(
    (gameId: string) => {
      if (!activeStation) return;
      mp.confirmSelection(activeStation.id, gameId);
      setGameMenuOpen(false);
      soundEngine.playPsStartup();
    },
    [activeStation, mp],
  );

  const handleGamepadButtonChange = useCallback(
    (next: GamepadState) => {
      if (!activeStation) return;
      if (seatedSlot === 'P1') {
        mp.emulatorRegistryRef.current.get(activeStation.id)?.ps1Machine.syncPadToEmulatorKeys('P1', next);
      } else if (seatedSlot === 'P2') {
        mp.sendP2Gamepad(activeStation.id, next);
      }
    },
    [activeStation, seatedSlot, mp],
  );

  const activeTvCount = useMemo(() => mp.stations.filter((s) => s.isOn).length, [mp.stations]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden text-slate-100">
      {/* Persistent 3D Isometric Ruko Viewport */}
      <RukoScene3D
        shellState={shellState}
        mp={mp}
        gamepadRef={gamepadRef}
        mobileMoveRef={mobileMoveRef}
        onNearestSeatChange={setNearestSeat}
        onSitSeat={handleSitSeat}
        onScoreAudio={() => soundEngine.playScoreChime()}
      />

      {/* TITLE SCREEN OVERLAY */}
      {shellState === 'title' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10 bg-gradient-to-r from-[#0e121b]/92 via-[#0e121b]/65 to-transparent">
          <div className="max-w-md my-auto space-y-6">
            {/* Custom Inline SVG Title Lockup */}
            <div className="space-y-3">
              <svg width="56" height="32" viewBox="0 0 112 64" fill="none" aria-hidden="true">
                <rect x="2" y="2" width="108" height="60" rx="12" fill="#171d2b" stroke="#f59e0b" strokeWidth="3" />
                <polygon points="24,18 35,42 13,42" stroke="#34d399" strokeWidth="3.2" fill="none" />
                <circle cx="52" cy="31" r="11" stroke="#fb7185" strokeWidth="3.2" fill="none" />
                <line x1="69" y1="21" x2="86" y2="41" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
                <line x1="86" y1="21" x2="69" y2="41" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
                <rect x="92" y="22" width="12" height="18" rx="2" stroke="#f472b6" strokeWidth="2.8" fill="none" />
              </svg>
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight [text-wrap:balance]">
                RentalPS Virtual
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-sm">
                Ruko Rental PlayStation 3D multiplayer. Jalan keliling ruko, duduk di kursi TV tabung, dan main bareng P1/P2.
              </p>
            </div>

            <div className="space-y-4 bg-[#141926]/95 border border-slate-700/80 rounded-2xl p-5 shadow-2xl">
              <div className="space-y-1.5">
                <label htmlFor="player-nickname" className="block text-xs font-medium text-slate-300">
                  Nama Panggilan Pemain
                </label>
                <input
                  id="player-nickname"
                  type="text"
                  maxLength={18}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Contoh: Budi_WE2002"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0c1018] border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={handleStart}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Masuk Ruko</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVpsModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1e2436] hover:bg-[#272f46] text-slate-200 font-medium text-sm border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Server className="w-4 h-4 text-sky-400" />
                  <span>Config VPS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRomAdmin(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1e2436] hover:bg-[#272f46] text-slate-200 font-medium text-sm border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-amber-400" />
                  <span>Upload ROM</span>
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400 tracking-wide">
            WASD / Panah Jalan · Klik Kursi / E Duduk · Esc Keluar Kursi / Jeda
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD */}
      {shellState === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Stack: Perimeter Bar + Non-overlapping Toast */}
          <div className="flex flex-col items-center gap-2 w-full">
            {/* Top Bar Perimeter Clusters */}
            <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3 w-full">
              {/* Top-Left Room Readout */}
              <div className="pointer-events-auto flex items-center gap-3 bg-[#121621]/92 border border-slate-700/80 rounded-xl px-3.5 py-2 shadow-lg">
                <div>
                  <div className="font-display font-bold text-xs sm:text-sm text-white leading-none">
                    RentalPS Jaya Abadi
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-400 mt-1 flex items-center gap-2 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      {mp.onlineCount} Pemain
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Monitor className="w-3.5 h-3.5 text-amber-400" />
                      {activeTvCount}/{mp.stations.length} TV
                    </span>
                  </div>
                </div>
              </div>

              {/* Top-Center Active CRT TV Billing Strip (wraps cleanly to row 2 on <768px portrait) */}
              {activeStation && seatedSlot && (
                <div
                  data-testid="active-tv-hud"
                  className="pointer-events-auto order-last md:order-none w-full md:w-auto flex flex-wrap items-center justify-between md:justify-center gap-1.5 lg:gap-3 bg-[#121621]/94 border border-amber-500/40 rounded-xl px-2.5 lg:px-3.5 py-1.5 lg:py-2 shadow-xl"
                >
                  <div className="flex items-center gap-1.5 lg:gap-2">
                    <span className="font-display font-bold text-xs lg:text-sm text-amber-400">
                      {activeStation.name}
                    </span>
                    <span className="text-xs text-slate-300 font-medium">
                      {seatedSlot}
                    </span>
                    {activeStation.seats.P1.occupiedBy && activeStation.seats.P2.occupiedBy && (
                      <span className="text-[11px] font-mono text-emerald-400">
                        · {mp.webrtcStatus === 'connected' ? 'WebRTC P2P' : 'Sync'}
                      </span>
                    )}
                  </div>

                  <span
                    className="text-xs text-slate-200 font-medium truncate max-w-[9rem]"
                    title={activeStation.gameTitle}
                  >
                    {activeStation.gameTitle}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      mp.startSelecting(activeStation.id);
                      setGameMenuOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#1b2232] hover:bg-[#243049] border border-slate-700 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-amber-400" />
                    Ganti Game
                  </button>

                  <div className="flex items-center gap-1.5 font-mono text-xs lg:text-sm font-bold tabular-nums">
                    <span className={activeStation.billingSeconds <= 60 ? 'text-rose-400' : 'text-yellow-300'}>
                      {formatBillingTimer(activeStation.billingSeconds)}
                    </span>
                    <button
                      type="button"
                      onClick={() => mp.addBillingMinutes(activeStation.id, 15)}
                      aria-label="Tambah waktu 15 menit"
                      title="Tambah 15 Menit"
                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-sans font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      15m
                    </button>
                    <button
                      type="button"
                      onClick={() => mp.toggleTv(activeStation.id)}
                      aria-label={activeStation.isOn ? 'Matikan TV' : 'Nyalakan TV'}
                      title={activeStation.isOn ? 'Matikan TV' : 'Nyalakan TV'}
                      className={`p-1.5 rounded cursor-pointer ${
                        activeStation.isOn
                          ? 'bg-slate-700 hover:bg-rose-600 text-slate-200'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleStandUp}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    Berdiri
                  </button>
                </div>
              )}

              {/* Top-Right Compact Utility Buttons */}
              <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowStationsDrawer((v) => !v);
                  }}
                  aria-label="Daftar Stasiun TV"
                  className="p-2.5 lg:px-3 lg:py-2.5 rounded-xl bg-[#121621]/92 hover:bg-[#1c2233] border border-slate-700/80 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Monitor className="w-4 h-4 text-amber-400" />
                  <span className="hidden lg:inline">Daftar TV</span>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleMute();
                  }}
                  aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
                  className="p-2.5 rounded-xl bg-[#121621]/92 hover:bg-[#1c2233] border border-slate-700/80 text-slate-200 cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShellState('paused');
                  }}
                  aria-label="Jeda"
                  className="p-2.5 rounded-xl bg-[#121621]/92 hover:bg-[#1c2233] border border-slate-700/80 text-slate-200 cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Toast Feedback directly below Top Bar (never overlaps active-tv-hud) */}
            {toastMsg && (
              <div className="z-30 pointer-events-none px-4 py-1.5 rounded-xl bg-[#121621]/95 border border-amber-400/60 text-xs font-medium text-amber-100 shadow-lg whitespace-nowrap max-w-[92vw] truncate">
                {toastMsg}
              </div>
            )}
          </div>

          {/* Collapsible TV Billing & Seat Selector Drawer */}
          {showStationsDrawer && (
            <div className="pointer-events-auto self-end mt-2 w-full max-w-sm bg-[#121621]/95 border border-slate-700 rounded-2xl p-4 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-white">Stasiun TV & Billing</h2>
                <button
                  type="button"
                  onClick={() => setShowStationsDrawer(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <div className="space-y-2.5">
                {mp.stations.map((st) => (
                  <div
                    key={st.id}
                    className="p-3 rounded-xl bg-[#1a2030] border border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">
                        {st.name} · <span className="text-slate-400 font-normal">{st.gameTitle}</span>
                      </span>
                      <span className={`font-mono font-bold tabular-nums ${st.isOn ? 'text-amber-400' : 'text-slate-500'}`}>
                        {st.isOn ? formatBillingTimer(st.billingSeconds) : 'MATI'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['P1', 'P2'] as SeatSlot[]).map((slot) => {
                        const seat = st.seats[slot];
                        const isMine = seat.occupiedBy === mp.selfId;
                        const isTaken = Boolean(seat.occupiedBy && !isMine);
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={isTaken}
                            onClick={() => handleSitSeat(st.id, slot)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border truncate cursor-pointer ${
                              isMine
                                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                                : isTaken
                                  ? 'bg-slate-800/70 text-slate-500 border-slate-700 cursor-not-allowed'
                                  : 'bg-[#232b40] hover:bg-[#2c3652] text-slate-100 border-slate-600'
                            }`}
                          >
                            {isMine
                              ? `${slot}: Kamu`
                              : isTaken
                                ? `${slot}: ${seat.playerName}`
                                : `Duduk ${slot}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Portrait Mobile Landscape Recommendation Banner (positioned cleanly above center gamepad) */}
          {activeStation && !rotateBannerDismissed && (
            <div className="portrait-rotate-banner fixed bottom-[210px] left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[90vw] max-w-xs justify-between items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-950/95 border border-amber-500/60 text-[11px] text-amber-100 shadow-lg">
              <div className="flex items-center gap-2">
                <RotateCw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Putar HP ke Landscape agar gamepad lebih lega</span>
              </div>
              <button
                type="button"
                onClick={() => setRotateBannerDismissed(true)}
                className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-bold cursor-pointer shrink-0"
              >
                OK
              </button>
            </div>
          )}

          {/* Bottom Area: Analog Virtual Joystick + Proximity "Duduk (Main)" OR Virtual Controller */}
          {!activeStation ? (
            <div className="flex items-end justify-between gap-4">
              {/* Analog Virtual Joystick (touch & pointer draggable) */}
              <VirtualJoystick moveVecRef={mobileMoveRef} />

              {/* Center Proximity Seat Action */}
              <div className="mx-auto flex flex-col items-center gap-2">
                {nearestSeat && (
                  <button
                    type="button"
                    data-testid="sit-prompt-btn"
                    onClick={() => handleSitSeat(nearestSeat.stationId, nearestSeat.slot)}
                    className="pointer-events-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-xl cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Duduk (Main) · {nearestSeat.stationName} {nearestSeat.slot} [E]
                  </button>
                )}
                <div className="hidden sm:block text-xs text-slate-300/80 bg-[#0f131d]/80 px-3.5 py-1.5 rounded-lg border border-slate-800/80">
                  WASD / Panah atau Joystick · Klik Kursi / tekan E untuk Duduk (Main)
                </div>
              </div>

              <div className="hidden sm:block w-24" />
            </div>
          ) : (
            <VirtualControllerOverlay
              slotLabel={seatedSlot || 'P1'}
              gamepadRef={gamepadRef}
              onButtonChange={handleGamepadButtonChange}
              onLoadRom={(file) => handleLoadRom(activeStation.id, file)}
              onStandUp={handleStandUp}
            />
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {shellState === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            className="w-full max-w-sm rounded-2xl bg-[#131722] border border-slate-700 p-6 space-y-5 shadow-2xl"
          >
            <div>
              <h2 id="pause-title" className="font-display text-2xl font-bold text-white">
                Jeda Permainan
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {mp.selfPlayer?.name || 'Pemain'} · {mp.onlineCount} pemain di ruko
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setShellState('playing')}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => setShowVpsModal(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1d2333] hover:bg-[#262e42] text-slate-100 font-medium text-sm border border-slate-700 cursor-pointer"
              >
                Panduan & Config VPS Ubuntu
              </button>
              <button
                type="button"
                onClick={() => setShowRomAdmin(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1d2333] hover:bg-[#262e42] text-slate-100 font-medium text-sm border border-slate-700 cursor-pointer"
              >
                Kelola ROM (Admin)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (mp.selfPlayer?.seatedAt) mp.leaveCurrentSeat();
                  setShellState('title');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-sm cursor-pointer"
              >
                Keluar ke Lobi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME SELECTION MENU (P1 host, before the emulator boots / on "Ganti Game") */}
      {gameMenuOpen && activeStation && seatedSlot === 'P1' && shellState === 'playing' && (
        <div className="fixed inset-0 z-[45] flex items-center justify-center p-4 bg-black/45 pointer-events-auto">
          <div className="w-full max-w-md max-h-[82vh] overflow-y-auto rounded-2xl bg-[#121621]/98 border border-amber-500/40 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Pilih Game</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {activeStation.name} · P1 — game dimuat ke emulator setelah dipilih
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  mp.refreshGames();
                  setToastMsg('Memuat ulang daftar ROM...');
                  setTimeout(() => setToastMsg((p) => (p === 'Memuat ulang daftar ROM...' ? null : p)), 2600);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>

            {mp.games.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                Belum ada ROM di server. Upload lewat panel <span className="text-amber-300">Upload ROM</span>.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {mp.games.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handlePickGame(g.id)}
                    className="text-left px-3 py-2.5 rounded-xl bg-[#1a2030] hover:bg-[#243049] border border-slate-700 cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-white truncate">{g.title}</div>
                    <div className="text-[11px] text-slate-400">
                      {(g.core || 'psx').toUpperCase()}
                      {g.sizeBytes ? ` · ${(g.sizeBytes / 1048576).toFixed(0)} MB` : ''}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <VpsDeployModal open={showVpsModal} onClose={() => setShowVpsModal(false)} />
      <RomAdminModal open={showRomAdmin} onClose={() => setShowRomAdmin(false)} onCatalogChanged={() => mp.refreshGames()} />
    </div>
  );
}
