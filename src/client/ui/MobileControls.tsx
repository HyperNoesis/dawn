import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Zap } from 'lucide-react';

interface MobileControlsProps {
  visible: boolean;
  leftHanded: boolean;
  joystickScale: number;
  dashReady: boolean;
  dashCooldownRatio: number;
  isCircuit?: boolean;
  onMoveChange: (x: number, y: number) => void;
  onJumpChange: (pressed: boolean) => void;
  onDashChange: (pressed: boolean) => void;
  onSlideChange?: (pressed: boolean) => void;
  onCameraDrag: (dx: number, dy: number) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  visible,
  leftHanded,
  joystickScale,
  dashReady,
  dashCooldownRatio,
  isCircuit = false,
  onMoveChange,
  onJumpChange,
  onDashChange,
  onSlideChange,
  onCameraDrag,
}) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const camPointerId = useRef<number | null>(null);
  const lastCamPos = useRef<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  if (!visible) return null;

  const sizePx = Math.round(124 * joystickScale);
  const maxRadius = sizePx * 0.36;

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    const nx = dx / maxRadius;
    const ny = -dy / maxRadius; // up is +forward
    // Dead-zone of 14%
    const mag = Math.hypot(nx, ny);
    if (mag < 0.14) {
      onMoveChange(0, 0);
    } else {
      onMoveChange(nx, ny);
    }
  };

  const joystickBlock = (
    <div
      ref={joyRef}
      style={{ width: sizePx, height: sizePx }}
      className="relative rounded-full bg-[#0B0F14]/55 border border-white/20 backdrop-blur-sm touch-none pointer-events-auto flex items-center justify-center"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        joyPointerId.current = e.pointerId;
        updateJoystick(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (joyPointerId.current === e.pointerId) {
          updateJoystick(e.clientX, e.clientY);
        }
      }}
      onPointerUp={(e) => {
        if (joyPointerId.current === e.pointerId) {
          joyPointerId.current = null;
          setKnobOffset({ x: 0, y: 0 });
          onMoveChange(0, 0);
        }
      }}
      onPointerCancel={() => {
        joyPointerId.current = null;
        setKnobOffset({ x: 0, y: 0 });
        onMoveChange(0, 0);
      }}
      aria-label="Movement joystick"
    >
      <div
        className="w-12 h-12 rounded-full bg-white/85 border border-amber-400/70 shadow-md pointer-events-none"
        style={{
          transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
        }}
      />
    </div>
  );

  const actionBlock = (
    <div className="flex items-end gap-2.5 pointer-events-auto">
      {onSlideChange && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onSlideChange(true);
          }}
          onPointerUp={() => onSlideChange(false)}
          onPointerCancel={() => onSlideChange(false)}
          aria-label={isCircuit ? 'Drift' : 'Slide'}
          className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-full border border-[#1EA8A8]/70 bg-[#14213D]/85 text-[#E8DFD1] flex flex-col items-center justify-center transition-transform active:scale-95"
        >
          <ArrowDown className="w-4 h-4 text-[#1EA8A8]" />
          <span className="text-[9px] font-semibold leading-none mt-0.5">
            {isCircuit ? 'Drift' : 'Slide'}
          </span>
        </button>
      )}

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onDashChange(true);
        }}
        onPointerUp={() => onDashChange(false)}
        onPointerCancel={() => onDashChange(false)}
        aria-label={isCircuit ? 'Boost' : 'Dash'}
        className={`relative w-14 h-14 min-w-[56px] min-h-[56px] rounded-full border flex flex-col items-center justify-center transition-transform active:scale-95 ${
          dashReady
            ? 'bg-[#E9B44C] border-[#F6D37C] text-[#14213D]'
            : 'bg-[#14213D]/80 border-white/20 text-slate-300'
        }`}
      >
        <Zap className="w-5 h-5" />
        <span className="text-[10px] font-semibold leading-none mt-0.5 tabular-nums">
          {dashReady ? (isCircuit ? 'Boost' : 'Dash') : `${Math.ceil(dashCooldownRatio * (isCircuit ? 4 : 5))}s`}
        </span>
      </button>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onJumpChange(true);
        }}
        onPointerUp={() => onJumpChange(false)}
        onPointerCancel={() => onJumpChange(false)}
        aria-label={isCircuit ? 'Brake / Drift' : 'Jump'}
        className="w-16 h-16 min-w-[64px] min-h-[64px] rounded-full bg-[#E8DFD1] border border-white text-[#14213D] flex flex-col items-center justify-center shadow-lg transition-transform active:scale-95"
      >
        <ArrowUp className="w-6 h-6" />
        <span className="text-[10px] font-bold leading-none mt-0.5">
          {isCircuit ? 'Drift' : 'Jump'}
        </span>
      </button>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end">
      {/* Upper-right invisible drag region for mobile camera look */}
      <div
        className="pointer-events-auto absolute top-16 right-0 w-1/2 bottom-36 touch-none"
        onPointerDown={(e) => {
          camPointerId.current = e.pointerId;
          lastCamPos.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (camPointerId.current === e.pointerId && lastCamPos.current) {
            const dx = e.clientX - lastCamPos.current.x;
            const dy = e.clientY - lastCamPos.current.y;
            lastCamPos.current = { x: e.clientX, y: e.clientY };
            onCameraDrag(dx * 0.008, dy * 0.006);
          }
        }}
        onPointerUp={() => {
          camPointerId.current = null;
          lastCamPos.current = null;
        }}
        onPointerCancel={() => {
          camPointerId.current = null;
          lastCamPos.current = null;
        }}
      />

      <div
        className={`flex items-end justify-between px-5 pb-6 ${
          leftHanded ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {joystickBlock}
        {actionBlock}
      </div>
    </div>
  );
};
