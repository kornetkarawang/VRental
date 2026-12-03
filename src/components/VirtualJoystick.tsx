import { useRef, useState } from 'react';

interface VirtualJoystickProps {
  moveVecRef: React.MutableRefObject<{ x: number; z: number }>;
}

export function VirtualJoystick({ moveVecRef }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const maxRadius = 34;

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);

    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    setKnobOffset({ x: kx, y: ky });
    moveVecRef.current = {
      x: dist > 4 ? kx / maxRadius : 0,
      z: dist > 4 ? ky / maxRadius : 0,
    };
  };

  const resetStick = () => {
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    moveVecRef.current = { x: 0, z: 0 };
  };

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5 select-none touch-none">
      <div
        ref={baseRef}
        role="application"
        aria-label="Virtual Joystick"
        data-testid="virtual-joystick"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setActive(true);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!active) return;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 flex items-center justify-center cursor-grab active:cursor-grabbing transition-colors ${
          active
            ? 'bg-[#151a28]/92 border-amber-400/80'
            : 'bg-[#121621]/86 border-slate-600/80'
        } shadow-2xl`}
      >
        {/* Crosshair ring */}
        <div className="w-12 h-12 rounded-full border border-slate-700/70 pointer-events-none" />

        {/* Draggable thumb */}
        <div
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
          className={`absolute w-10 h-10 rounded-full border-2 shadow-lg pointer-events-none ${
            active
              ? 'bg-amber-400 border-amber-200'
              : 'bg-slate-300 border-slate-100'
          }`}
        />
      </div>
      <span className="text-[11px] font-medium text-slate-300/85 bg-[#0f131d]/80 px-2 py-0.5 rounded">
        Joystick
      </span>
    </div>
  );
}
