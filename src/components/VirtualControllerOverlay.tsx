import { useEffect, useRef } from 'react';
import type { GamepadState } from '../game/types';
import { VirtualController } from '../ui/VirtualController.js';

interface VirtualControllerOverlayProps {
  slotLabel: 'P1' | 'P2';
  gamepadRef: React.MutableRefObject<GamepadState>;
  onButtonChange: (next: GamepadState) => void;
  onLoadRom: (file: File) => void;
  onStandUp: () => void;
}

export function VirtualControllerOverlay({
  slotLabel,
  gamepadRef,
  onButtonChange,
  onLoadRom,
  onStandUp,
}: VirtualControllerOverlayProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  const onButtonChangeRef = useRef(onButtonChange);
  onButtonChangeRef.current = onButtonChange;

  const onLoadRomRef = useRef(onLoadRom);
  onLoadRomRef.current = onLoadRom;

  const onStandUpRef = useRef(onStandUp);
  onStandUpRef.current = onStandUp;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const controller = new VirtualController(el, {
      slotLabel,
      gamepadRef,
      onButtonChange: (next) => onButtonChangeRef.current(next),
      onLoadRom: (file) => onLoadRomRef.current(file),
      onStandUp: () => onStandUpRef.current(),
    });

    return () => {
      controller.destroy();
    };
  }, [slotLabel, gamepadRef]);

  return <div ref={hostRef} className="pointer-events-none fixed inset-0 z-20" />;
}
