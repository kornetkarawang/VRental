import { formatBillingTimer } from './roomLayout';
import type { GamepadState } from './types';
import { createEmptyGamepad } from './types';

/**
 * Internal render resolution multiplier for the CRT canvas. The simulation is
 * authored in a 256x192 logical space; the canvas is CRT_SCALE times larger so
 * the texture stays crisp when the TV is viewed close on phones.
 */
export const CRT_SCALE = 2;
export const CRT_LOGICAL_W = 256;
export const CRT_LOGICAL_H = 192;

export interface CrtSerializableState {
  gameId: string;
  tick: number;
  p1Score: number;
  p2Score: number;
  p1X: number;
  p1Y: number;
  p2X: number;
  p2Y: number;
  ballX: number;
  ballY: number;
  p1Hp: number;
  p2Hp: number;
  p1Angle: number;
  p2Angle: number;
  bannerText: string;
  bannerTimer: number;
}

export class CrtScreenController {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private gameId: string;
  private state: CrtSerializableState;
  private ballVx = 0;
  private ballVy = 0;
  private p1Speed = 0;
  private p2Speed = 0;
  private p1Cooldown = 0;
  private p2Cooldown = 0;

  constructor(initialGameId = 'bola99') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CRT_LOGICAL_W * CRT_SCALE;
    this.canvas.height = CRT_LOGICAL_H * CRT_SCALE;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D context for CRT screen');
    this.ctx = ctx;
    this.gameId = initialGameId;
    this.state = this.createInitialState(initialGameId);
  }

  private normalizeGameId(gameId: string): 'tekken3' | 'ctr' | 'winning_eleven' | 'bishibashi' {
    if (gameId === 'ctr' || gameId === 'balapgp') return 'ctr';
    if (gameId === 'winning_eleven' || gameId === 'bola99') return 'winning_eleven';
    if (gameId === 'bishibashi') return 'bishibashi';
    return 'tekken3';
  }

  private createInitialState(rawGameId: string): CrtSerializableState {
    const gameId = this.normalizeGameId(rawGameId);
    if (gameId === 'ctr') {
      return {
        gameId: rawGameId,
        tick: 0,
        p1Score: 1,
        p2Score: 1,
        p1X: 128,
        p1Y: 152,
        p2X: 112,
        p2Y: 164,
        ballX: 0,
        ballY: 0,
        p1Hp: 100,
        p2Hp: 100,
        p1Angle: 0,
        p2Angle: 0,
        bannerText: 'CRASH TEAM RACING',
        bannerTimer: 60,
      };
    }
    if (gameId === 'tekken3') {
      return {
        gameId: rawGameId,
        tick: 0,
        p1Score: 0,
        p2Score: 0,
        p1X: 74,
        p1Y: 136,
        p2X: 182,
        p2Y: 136,
        ballX: 0,
        ballY: 0,
        p1Hp: 100,
        p2Hp: 100,
        p1Angle: 1,
        p2Angle: -1,
        bannerText: 'TEKKEN 3 · FIGHT!',
        bannerTimer: 60,
      };
    }
    if (gameId === 'bishibashi') {
      return {
        gameId: rawGameId,
        tick: 0,
        p1Score: 0,
        p2Score: 0,
        p1X: 64,
        p1Y: 0,
        p2X: 192,
        p2Y: 0,
        ballX: 0, // active prompt lane: 0=square, 1=cross, 2=circle
        ballY: 90,
        p1Hp: 100,
        p2Hp: 100,
        p1Angle: 0,
        p2Angle: 0,
        bannerText: 'BISHI BASHI!',
        bannerTimer: 60,
      };
    }
    return {
      gameId: rawGameId,
      tick: 0,
      p1Score: 0,
      p2Score: 0,
      p1X: 70,
      p1Y: 96,
      p2X: 186,
      p2Y: 96,
      ballX: 128,
      ballY: 96,
      p1Hp: 100,
      p2Hp: 100,
      p1Angle: 0,
      p2Angle: Math.PI,
      bannerText: 'WINNING ELEVEN',
      bannerTimer: 50,
    };
  }

  public setGame(gameId: string) {
    if (this.gameId !== gameId) {
      this.gameId = gameId;
      this.state = this.createInitialState(gameId);
      this.ballVx = 0;
      this.ballVy = 0;
      this.p1Speed = 0;
      this.p2Speed = 0;
    }
  }

  public getSerializableState(): CrtSerializableState {
    return { ...this.state };
  }

  public applyRemoteState(remote: CrtSerializableState) {
    if (!remote) return;
    this.gameId = remote.gameId;
    this.state = { ...remote };
  }

  /**
   * Advances simulation when local client is P1 Host (or standalone demo preview).
   */
  public stepSimulation(
    dt: number,
    p1Pad: GamepadState,
    p2Pad: GamepadState | null,
    hasP2Human: boolean,
    onScore?: () => void,
  ) {
    const s = this.state;
    const scale = Math.min(dt * 60, 2.5);
    s.tick += 1;
    if (s.bannerTimer > 0) s.bannerTimer = Math.max(0, s.bannerTimer - scale);
    this.p1Cooldown = Math.max(0, this.p1Cooldown - scale);
    this.p2Cooldown = Math.max(0, this.p2Cooldown - scale);

    // Simple AI opponent when P2 seat is empty so solo players have instant fun
    const effectiveP2 = hasP2Human && p2Pad ? p2Pad : this.computeCpuPad();

    const kind = this.normalizeGameId(s.gameId);
    if (kind === 'winning_eleven') {
      this.stepSoccer(scale, p1Pad, effectiveP2, onScore);
    } else if (kind === 'ctr') {
      this.stepRacing(scale, p1Pad, effectiveP2, onScore);
    } else if (kind === 'bishibashi') {
      this.stepBishiBashi(scale, p1Pad, effectiveP2, onScore);
    } else {
      this.stepFighting(scale, p1Pad, effectiveP2, onScore);
    }
  }

  private stepBishiBashi(scale: number, p1: GamepadState, p2: GamepadState, onScore?: () => void) {
    const s = this.state;
    const targetLane = s.ballX % 3;
    const hitMatch = (pad: GamepadState) =>
      (targetLane === 0 && pad.square) ||
      (targetLane === 1 && pad.cross) ||
      (targetLane === 2 && pad.circle);

    if (hitMatch(p1) && this.p1Cooldown <= 0) {
      this.p1Cooldown = 14;
      s.p1Score += 1;
      s.ballX = (targetLane + 1 + (s.tick % 2)) % 3;
      s.bannerText = 'P1 CEPAT!';
      s.bannerTimer = 22;
      onScore?.();
    }
    if (hitMatch(p2) && this.p2Cooldown <= 0) {
      this.p2Cooldown = 18;
      s.p2Score += 1;
      s.ballX = (targetLane + 2) % 3;
    }
    s.p1Y = Math.max(0, s.p1Y - scale);
  }

  private computeCpuPad(): GamepadState {
    const pad = createEmptyGamepad();
    const s = this.state;
    const kind = this.normalizeGameId(s.gameId);
    if (kind === 'winning_eleven') {
      if (s.ballX < s.p2X - 4) pad.left = true;
      else if (s.ballX > s.p2X + 4) pad.right = true;
      if (s.ballY < s.p2Y - 4) pad.up = true;
      else if (s.ballY > s.p2Y + 4) pad.down = true;
      if (Math.hypot(s.ballX - s.p2X, s.ballY - s.p2Y) < 16 && s.p2X < 120) {
        pad.square = true;
      }
    } else if (kind === 'ctr') {
      pad.cross = true;
      const cx = 128;
      const cy = 96;
      const targetAngle = Math.atan2(cy - s.p2Y, cx - s.p2X) + Math.PI / 2;
      let diff = targetAngle - s.p2Angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (diff > 0.15) pad.right = true;
      if (diff < -0.15) pad.left = true;
    } else if (kind === 'bishibashi') {
      if (s.tick % 50 === 0) {
        const lane = s.ballX % 3;
        if (lane === 0) pad.square = true;
        else if (lane === 1) pad.cross = true;
        else pad.circle = true;
      }
    } else {
      const dist = s.p2X - s.p1X;
      if (dist > 34) pad.left = true;
      else if (dist < 20) pad.right = true;
      else if (s.tick % 45 === 0) pad.square = true;
      else if (s.tick % 65 === 0) pad.cross = true;
    }
    return pad;
  }

  private stepSoccer(scale: number, p1: GamepadState, p2: GamepadState, onScore?: () => void) {
    const s = this.state;
    const p1Spd = (p1.r1 ? 2.6 : 1.85) * scale;
    const p2Spd = (p2.r1 ? 2.6 : 1.85) * scale;

    if (p1.left) s.p1X -= p1Spd;
    if (p1.right) s.p1X += p1Spd;
    if (p1.up) s.p1Y -= p1Spd;
    if (p1.down) s.p1Y += p1Spd;

    if (p2.left) s.p2X -= p2Spd;
    if (p2.right) s.p2X += p2Spd;
    if (p2.up) s.p2Y -= p2Spd;
    if (p2.down) s.p2Y += p2Spd;

    s.p1X = Math.max(20, Math.min(236, s.p1X));
    s.p1Y = Math.max(30, Math.min(176, s.p1Y));
    s.p2X = Math.max(20, Math.min(236, s.p2X));
    s.p2Y = Math.max(30, Math.min(176, s.p2Y));

    // Ball dribble & kick
    const handleTouch = (px: number, py: number, pad: GamepadState, dirDefault: number) => {
      const dx = s.ballX - px;
      const dy = s.ballY - py;
      const d = Math.hypot(dx, dy);
      if (d < 13 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const kickPower = pad.square ? 4.8 : pad.cross ? 3.2 : 1.65;
        this.ballVx = nx * kickPower + (pad.square ? dirDefault * 1.4 : 0);
        this.ballVy = ny * kickPower;
      }
    };

    handleTouch(s.p1X, s.p1Y, p1, 1);
    handleTouch(s.p2X, s.p2Y, p2, -1);

    s.ballX += this.ballVx * scale;
    s.ballY += this.ballVy * scale;
    this.ballVx *= Math.pow(0.95, scale);
    this.ballVy *= Math.pow(0.95, scale);

    // Goal check (left/right goal mouths y in [74, 130])
    const inGoalY = s.ballY >= 74 && s.ballY <= 130;
    if (s.ballX < 16) {
      if (inGoalY) {
        s.p2Score += 1;
        s.bannerText = 'GOL P2!';
        s.bannerTimer = 70;
        this.resetSoccerPositions();
        onScore?.();
        return;
      }
      s.ballX = 16;
      this.ballVx = Math.abs(this.ballVx) * 0.8;
    }
    if (s.ballX > 240) {
      if (inGoalY) {
        s.p1Score += 1;
        s.bannerText = 'GOL P1!';
        s.bannerTimer = 70;
        this.resetSoccerPositions();
        onScore?.();
        return;
      }
      s.ballX = 240;
      this.ballVx = -Math.abs(this.ballVx) * 0.8;
    }

    if (s.ballY < 28) {
      s.ballY = 28;
      this.ballVy = Math.abs(this.ballVy) * 0.8;
    }
    if (s.ballY > 178) {
      s.ballY = 178;
      this.ballVy = -Math.abs(this.ballVy) * 0.8;
    }
  }

  private resetSoccerPositions() {
    const s = this.state;
    s.p1X = 70;
    s.p1Y = 96;
    s.p2X = 186;
    s.p2Y = 96;
    s.ballX = 128;
    s.ballY = 96;
    this.ballVx = 0;
    this.ballVy = 0;
  }

  private stepRacing(scale: number, p1: GamepadState, p2: GamepadState, onScore?: () => void) {
    const s = this.state;
    const drive = (
      x: number,
      y: number,
      angle: number,
      speed: number,
      pad: GamepadState,
    ) => {
      let nextAngle = angle;
      let nextSpeed = speed;
      if (pad.left) nextAngle -= 0.065 * scale;
      if (pad.right) nextAngle += 0.065 * scale;
      const accel = pad.cross ? (pad.r1 ? 0.14 : 0.095) : 0;
      if (accel > 0) nextSpeed = Math.min(pad.r1 ? 2.9 : 2.2, nextSpeed + accel * scale);
      else if (pad.square) nextSpeed = Math.max(-0.8, nextSpeed - 0.12 * scale);
      else nextSpeed *= Math.pow(0.95, scale);

      const nx = Math.max(18, Math.min(238, x + Math.cos(nextAngle) * nextSpeed * scale));
      const ny = Math.max(26, Math.min(178, y + Math.sin(nextAngle) * nextSpeed * scale));
      return { nx, ny, nextAngle, nextSpeed };
    };

    const r1 = drive(s.p1X, s.p1Y, s.p1Angle, this.p1Speed, p1);
    const prevP1X = s.p1X;
    s.p1X = r1.nx;
    s.p1Y = r1.ny;
    s.p1Angle = r1.nextAngle;
    this.p1Speed = r1.nextSpeed;

    const r2 = drive(s.p2X, s.p2Y, s.p2Angle, this.p2Speed, p2);
    const prevP2X = s.p2X;
    s.p2X = r2.nx;
    s.p2Y = r2.ny;
    s.p2Angle = r2.nextAngle;
    this.p2Speed = r2.nextSpeed;

    // Cross start/finish line at x = 128 in lower straight (y > 130)
    if (prevP1X < 128 && s.p1X >= 128 && s.p1Y > 125) {
      s.p1Score += 1;
      s.bannerText = `P1 LAP ${s.p1Score}`;
      s.bannerTimer = 50;
      onScore?.();
    }
    if (prevP2X < 128 && s.p2X >= 128 && s.p2Y > 125) {
      s.p2Score += 1;
    }
  }

  private stepFighting(scale: number, p1: GamepadState, p2: GamepadState, onScore?: () => void) {
    const s = this.state;
    if (p1.left) s.p1X -= 1.8 * scale;
    if (p1.right) s.p1X += 1.8 * scale;
    if (p2.left) s.p2X -= 1.8 * scale;
    if (p2.right) s.p2X += 1.8 * scale;

    s.p1X = Math.max(28, Math.min(s.p2X - 16, s.p1X));
    s.p2X = Math.min(228, Math.max(s.p1X + 16, s.p2X));

    // Jump hop visual
    s.p1Y = p1.up ? 112 : 136;
    s.p2Y = p2.up ? 112 : 136;

    const dist = Math.abs(s.p2X - s.p1X);
    if ((p1.square || p1.cross || p1.triangle) && this.p1Cooldown <= 0) {
      this.p1Cooldown = 18;
      if (dist < 32 && !p2.l1) {
        const dmg = p1.triangle ? 16 : p1.cross ? 11 : 8;
        s.p2Hp = Math.max(0, s.p2Hp - dmg);
        s.bannerText = p1.triangle ? 'JURUS!' : 'KENA!';
        s.bannerTimer = 25;
      }
    }

    if ((p2.square || p2.cross || p2.triangle) && this.p2Cooldown <= 0) {
      this.p2Cooldown = 20;
      if (dist < 32 && !p1.l1) {
        const dmg = p2.triangle ? 16 : p2.cross ? 11 : 8;
        s.p1Hp = Math.max(0, s.p1Hp - dmg);
      }
    }

    if (s.p1Hp <= 0 || s.p2Hp <= 0) {
      if (s.p2Hp <= 0) s.p1Score += 1;
      else s.p2Score += 1;
      s.bannerText = s.p2Hp <= 0 ? 'P1 MENANG!' : 'P2 MENANG!';
      s.bannerTimer = 70;
      s.p1Hp = 100;
      s.p2Hp = 100;
      s.p1X = 74;
      s.p2X = 182;
      onScore?.();
    }
  }

  /**
   * Renders the CRT screen (standby AV-1 blue screen if off, or active retro PS1 game).
   */
  public render(isOn: boolean, billingSeconds: number, stationName: string) {
    const ctx = this.ctx;
    // Draw in the 256x192 logical space, scaled up to the larger canvas.
    ctx.save();
    ctx.scale(CRT_SCALE, CRT_SCALE);
    const w = CRT_LOGICAL_W;
    const h = CRT_LOGICAL_H;

    if (!isOn) {
      // Plain dark CRT standby (no glare streaks -> easier on the eyes)
      ctx.fillStyle = '#0c1017';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${stationName} · STANDBY`, w / 2, h / 2 - 4);
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText('Duduk di kursi untuk mulai', w / 2, h / 2 + 14);
      ctx.textAlign = 'left';
      this.drawScanlines(ctx, w, h);
      ctx.restore();
      return;
    }

    const s = this.state;
    const kind = this.normalizeGameId(s.gameId);
    if (kind === 'winning_eleven') {
      this.drawSoccer(ctx, w, h);
    } else if (kind === 'ctr') {
      this.drawRacing(ctx, w, h);
    } else if (kind === 'bishibashi') {
      this.drawBishiBashi(ctx, w, h);
    } else {
      this.drawFighting(ctx, w, h);
    }

    // Top-right billing OSD on CRT screen
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(w - 58, 4, 52, 16);
    ctx.fillStyle = billingSeconds <= 60 ? '#f87171' : '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatBillingTimer(billingSeconds), w - 9, 15);
    ctx.textAlign = 'left';

    if (s.bannerTimer > 0 && s.bannerText) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(46, 78, w - 92, 28);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(46, 78, w - 92, 28);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.bannerText, w / 2, 96);
      ctx.textAlign = 'left';
    }

    this.drawScanlines(ctx, w, h);
    ctx.restore();
  }

  private drawSoccer(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const s = this.state;
    // Striped grass pitch
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
      ctx.fillRect(i * (w / 8), 22, w / 8, h - 22);
    }
    // Scoreboard strip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`P1 ${s.p1Score}`, 10, 15);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('-', 54, 15);
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`${s.p2Score} P2`, 66, 15);

    // Field lines & goals
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(16, 28, w - 32, h - 40);
    ctx.beginPath();
    ctx.moveTo(w / 2, 28);
    ctx.lineTo(w / 2, h - 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, 102, 22, 0, Math.PI * 2);
    ctx.stroke();
    // Goals
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(6, 74, 10, 56);
    ctx.fillRect(w - 16, 74, 10, 56);

    // P1 & P2 sprites
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(s.p1X, s.p1Y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(s.p2X, s.p2Y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Ball
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.ballX, s.ballY, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawRacing(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const s = this.state;
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 22, w, h - 22);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`P1 L${s.p1Score}`, 10, 15);
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`P2 L${s.p2Score}`, 74, 15);

    // Oval asphalt circuit
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 36;
    ctx.beginPath();
    ctx.ellipse(w / 2, 105, 86, 54, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.ellipse(w / 2, 105, 86, 54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Finish line
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(125, 141, 6, 36);

    const drawKart = (x: number, y: number, ang: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.fillRect(-7, -5, 14, 10);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(3, -3, 4, 6);
      ctx.restore();
    };

    drawKart(s.p1X, s.p1Y, s.p1Angle, '#3b82f6');
    drawKart(s.p2X, s.p2Y, s.p2Angle, '#ef4444');
  }

  private drawFighting(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const s = this.state;
    // Retro sunset dojo backdrop
    const grad = ctx.createLinearGradient(0, 22, 0, 144);
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(1, '#c2410c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 22, w, 124);

    // Floor
    ctx.fillStyle = '#44403c';
    ctx.fillRect(0, 146, w, h - 146);

    // HP Bars
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 7, 78, 10);
    ctx.fillRect(108, 7, 78, 10);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(10, 7, (78 * s.p1Hp) / 100, 10);
    ctx.fillRect(108 + 78 - (78 * s.p2Hp) / 100, 7, (78 * s.p2Hp) / 100, 10);

    // Fighters
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(s.p1X - 9, s.p1Y - 26, 18, 36);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(s.p1X - 6, s.p1Y - 38, 12, 12);

    ctx.fillStyle = '#e11d48';
    ctx.fillRect(s.p2X - 9, s.p2Y - 26, 18, 36);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(s.p2X - 6, s.p2Y - 38, 12, 12);
  }

  private drawBishiBashi(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const s = this.state;
    ctx.fillStyle = '#3b0764';
    ctx.fillRect(0, 0, w, h);

    // Top arcade scoreboard
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`P1 ${s.p1Score}`, 10, 17);
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`P2 ${s.p2Score}`, 76, 17);

    const active = s.ballX % 3;
    const labels = [
      { txt: '□', color: '#f472b6', name: 'KOTAK' },
      { txt: '×', color: '#38bdf8', name: 'SILANG' },
      { txt: '○', color: '#fb7185', name: 'BULAT' },
    ];
    labels.forEach((item, idx) => {
      const cx = 56 + idx * 72;
      const cy = 114;
      const isLit = idx === active;
      ctx.fillStyle = isLit ? item.color : '#1e1b4b';
      ctx.beginPath();
      ctx.arc(cx, cy, isLit ? 26 : 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = isLit ? 3 : 1.5;
      ctx.stroke();

      ctx.fillStyle = isLit ? '#090d16' : item.color;
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.txt, cx, cy + 6);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(item.name, cx, 162);
      ctx.textAlign = 'left';
    });
  }

  private drawScanlines(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
  }
}
