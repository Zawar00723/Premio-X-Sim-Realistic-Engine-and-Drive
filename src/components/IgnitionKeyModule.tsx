import React, { useRef, useState } from 'react';
import { IgnitionState, SimulatorState } from '../types/simulator';
import { instantPointerButton } from '../utils/pointerControls';

interface IgnitionKeyModuleProps {
  state: SimulatorState;
  compact?: boolean;
  onInsertKey: () => void;
  onRemoveKey: () => void;
  onSetIgnition: (mode: IgnitionState) => void;
  onCrankStart: () => void;
  onCrankEnd: () => void;
}

const DETENT_ANGLES: Record<IgnitionState, number> = {
  OFF: -54,
  ACC: -18,
  ON: 18,
  START: 56,
};

function angleToIgnition(deg: number): IgnitionState {
  if (deg < -36) return 'OFF';
  if (deg < 0) return 'ACC';
  if (deg < 38) return 'ON';
  return 'START';
}

export const IgnitionKeyModule: React.FC<IgnitionKeyModuleProps> = ({
  state,
  compact = false,
  onInsertKey,
  onRemoveKey,
  onSetIgnition,
  onCrankStart,
  onCrankEnd,
}) => {
  const keyBoxRef = useRef<HTMLDivElement | null>(null);
  const cylinderRef = useRef<HTMLDivElement | null>(null);

  // Dragging key from Key Box -> Cylinder (or back)
  const [draggingKey, setDraggingKey] = useState<{
    active: boolean;
    x: number;
    y: number;
    hoverTarget: 'CYLINDER' | 'KEYBOX' | null;
    from: 'KEYBOX' | 'CYLINDER';
  } | null>(null);

  // Rotating inserted key inside cylinder
  const [rotDragDeg, setRotDragDeg] = useState<number | null>(null);

  const keyDragMeta = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
    from: 'KEYBOX' as 'KEYBOX' | 'CYLINDER',
  });

  const rotDragMeta = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    startAngle: -54,
    lastDetent: 'OFF' as IgnitionState,
    moved: false,
    pulledOut: false,
  });

  const isInsideRect = (el: HTMLDivElement | null, x: number, y: number, pad = 22) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  };

  // --- KEY BOX DRAG / TAP HANDLERS (Insert key) ---
  const handleKeyBoxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (state.keyInIgnition) {
      // If key is in cylinder at OFF, tapping Key Box pulls key back into Key Box
      if (state.ignition === 'OFF') {
        onRemoveKey();
      }
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    keyDragMeta.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      from: 'KEYBOX',
    };
    setDraggingKey({
      active: true,
      x: e.clientX,
      y: e.clientY,
      hoverTarget: null,
      from: 'KEYBOX',
    });
  };

  const handleKeyBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingKey || keyDragMeta.current.pointerId !== e.pointerId) return;
    const dist = Math.hypot(
      e.clientX - keyDragMeta.current.startX,
      e.clientY - keyDragMeta.current.startY
    );
    if (dist > 7) keyDragMeta.current.moved = true;

    const overCylinder = isInsideRect(cylinderRef.current, e.clientX, e.clientY, 26);
    setDraggingKey({
      active: true,
      x: e.clientX,
      y: e.clientY,
      hoverTarget: overCylinder ? 'CYLINDER' : null,
      from: 'KEYBOX',
    });
  };

  const finishKeyBoxDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingKey || keyDragMeta.current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const overCylinder = isInsideRect(cylinderRef.current, e.clientX, e.clientY, 28);
    // Allow either dragging onto cylinder OR simple tap on key in box to insert
    if (overCylinder || !keyDragMeta.current.moved) {
      onInsertKey();
    }
    setDraggingKey(null);
    keyDragMeta.current.pointerId = -1;
  };

  // --- CYLINDER ROTARY DRAG HANDLERS (Turn OFF -> ACC -> ON -> START, or pull out in OFF) ---
  const handleCylinderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!state.keyInIgnition) {
      // Tapping empty keyhole flashes/inserts conveniently? No, prompt wants key box insertion,
      // but if user taps cylinder gently while empty we keep visual prompt active!
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startAngle = DETENT_ANGLES[state.ignition];
    rotDragMeta.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startAngle,
      lastDetent: state.ignition,
      moved: false,
      pulledOut: false,
    };
    setRotDragDeg(startAngle);
  };

  const handleCylinderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rotDragMeta.current.pointerId !== e.pointerId || rotDragMeta.current.pulledOut) return;
    const dx = e.clientX - rotDragMeta.current.startX;
    const dy = e.clientY - rotDragMeta.current.startY;
    if (Math.hypot(dx, dy) > 6) {
      rotDragMeta.current.moved = true;
    }

    // If dragging from OFF over to the Key Box (leftwards/into Key Box), extract key cleanly!
    if (
      rotDragMeta.current.lastDetent === 'OFF' &&
      isInsideRect(keyBoxRef.current, e.clientX, e.clientY, 16)
    ) {
      rotDragMeta.current.pulledOut = true;
      setRotDragDeg(null);
      onRemoveKey();
      return;
    }

    // Horizontal + subtle downward-clockwise drag turns key smoothly through detents
    const nextAngle = Math.max(-58, Math.min(58, rotDragMeta.current.startAngle + dx * 1.15));
    setRotDragDeg(nextAngle);

    const nextDetent = angleToIgnition(nextAngle);
    if (nextDetent !== rotDragMeta.current.lastDetent) {
      const prevDetent = rotDragMeta.current.lastDetent;
      rotDragMeta.current.lastDetent = nextDetent;
      if (nextDetent === 'START') {
        onCrankStart();
      } else {
        if (prevDetent === 'START') {
          onCrankEnd();
        }
        onSetIgnition(nextDetent);
      }
    }
  };

  const handleCylinderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rotDragMeta.current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (rotDragMeta.current.lastDetent === 'START') {
      onCrankEnd();
    }
    rotDragMeta.current.pointerId = -1;
    setRotDragDeg(null);
  };

  const displayAngle = rotDragDeg !== null ? rotDragDeg : DETENT_ANGLES[state.ignition];
  const isPowered = state.ignition === 'ON' || state.ignition === 'START';

  return (
    <div className="w-full relative select-none">
      <div className={`grid grid-cols-12 ${compact ? 'gap-1.5' : 'gap-2.5'} items-stretch`}>
        {/* KEY STORAGE BOX */}
        <div
          ref={keyBoxRef}
          onPointerDown={handleKeyBoxPointerDown}
          onPointerMove={handleKeyBoxPointerMove}
          onPointerUp={finishKeyBoxDrag}
          onPointerCancel={finishKeyBoxDrag}
          onLostPointerCapture={finishKeyBoxDrag}
          onContextMenu={(e) => e.preventDefault()}
          role="button"
          tabIndex={0}
          aria-label={
            state.keyInIgnition
              ? state.ignition === 'OFF'
                ? 'Key Box: Tap to pull key out of ignition'
                : 'Key Box: Key locked while ignition is ACC or ON'
              : 'Key Box: Drag or tap key to insert into ignition'
          }
          className={`col-span-5 relative rounded-xl tex-console-panel border transition-colors touch-none flex flex-col items-center justify-between ${
            compact
              ? 'px-1.5 py-1 min-h-[44px] sm:px-2 sm:py-1.5 sm:min-h-[62px]'
              : 'p-2 min-h-[74px]'
          } ${
            !state.keyInIgnition
              ? 'border-amber-400/35 hover:border-amber-300/60 cursor-grab active:cursor-grabbing'
              : state.ignition === 'OFF'
              ? 'border-sky-400/30 hover:border-sky-400/60 cursor-pointer'
              : 'border-white/[0.08] cursor-default'
          }`}
        >
          <div className="w-full flex items-center justify-between px-0.5">
            <span className="text-[8.5px] sm:text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Key Box
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !state.keyInIgnition
                  ? 'bg-amber-400'
                  : state.ignition === 'OFF'
                  ? 'bg-sky-400'
                  : 'bg-emerald-400'
              }`}
            />
          </div>

          {!state.keyInIgnition ? (
            <div className="my-auto flex flex-col items-center gap-0.5">
              {/* Realistic Toyota Premio Transponder Key SVG */}
              <svg
                viewBox="0 0 88 32"
                className={`${compact ? 'w-10 h-3.5 sm:w-12 sm:h-4' : 'w-16 h-6'} drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] ${
                  draggingKey?.from === 'KEYBOX' ? 'opacity-25' : 'opacity-100'
                }`}
              >
                {/* Metal Cut Blade */}
                <path
                  d="M42 13 H82 L86 16 L82 19 H76 V17 H72 V19 H65 V17 H59 V19 H42 Z"
                  fill="#cbd5e1"
                  stroke="#64748b"
                  strokeWidth="0.9"
                />
                <line x1="45" y1="15.5" x2="79" y2="15.5" stroke="#475569" strokeWidth="1" />
                {/* Molded Black Fob Bow */}
                <rect x="4" y="4" width="40" height="24" rx="8" fill="#181b22" stroke="#3b4252" strokeWidth="1.2" />
                <circle cx="11" cy="16" r="2.6" fill="#090b0f" stroke="#475569" strokeWidth="1" />
                {/* Toyota Emblem Hint */}
                <ellipse cx="26" cy="16" rx="7" ry="4.5" fill="none" stroke="#94a3b8" strokeWidth="1" />
                <ellipse cx="26" cy="15.2" rx="2.6" ry="3.8" fill="none" stroke="#94a3b8" strokeWidth="0.8" />
              </svg>
              <span className="text-[8.5px] sm:text-[9px] font-medium text-amber-200/90 leading-none text-center">
                Drag / tap key
              </span>
            </div>
          ) : (
            <div className="my-auto flex flex-col items-center gap-0.5">
              <div className="w-10 sm:w-12 h-2.5 sm:h-3.5 rounded-full bg-[#07090d] border border-white/[0.06] shadow-inner" />
              <span className="text-[8.5px] sm:text-[9px] text-slate-400 text-center leading-none">
                {state.ignition === 'OFF' ? 'Tap to pull' : 'Key locked'}
              </span>
            </div>
          )}
        </div>

        {/* ROTARY DRAGGABLE IGNITION CYLINDER */}
        <div
          ref={cylinderRef}
          onPointerDown={handleCylinderPointerDown}
          onPointerMove={handleCylinderPointerMove}
          onPointerUp={handleCylinderPointerUp}
          onPointerCancel={handleCylinderPointerUp}
          onLostPointerCapture={handleCylinderPointerUp}
          onContextMenu={(e) => e.preventDefault()}
          className={`col-span-7 relative rounded-xl tex-console-panel border transition-colors touch-none flex items-center justify-between ${
            compact
              ? 'px-1.5 py-1 min-h-[44px] gap-1 sm:px-2 sm:py-1.5 sm:min-h-[62px] sm:gap-1.5'
              : 'px-2.5 py-2 min-h-[74px] gap-2'
          } ${
            draggingKey?.hoverTarget === 'CYLINDER'
              ? 'border-sky-400 ring-2 ring-sky-400/40'
              : state.isCranking
              ? 'border-amber-400/70'
              : isPowered
              ? 'border-sky-400/40'
              : 'border-white/[0.1]'
          } ${state.keyInIgnition ? 'cursor-ew-resize' : 'cursor-default'}`}
        >
          {/* Left: Detent Quick Indicators + Instruction */}
          <div className="flex flex-col justify-between h-full py-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-0.5 sm:gap-1">
              {(['OFF', 'ACC', 'ON'] as const).map((pos) => {
                const active =
                  state.keyInIgnition &&
                  (state.ignition === pos || (pos === 'ON' && state.ignition === 'START'));
                return (
                  <button
                    key={pos}
                    type="button"
                    disabled={!state.keyInIgnition}
                    {...instantPointerButton(() => onSetIgnition(pos), {
                      stopPropagation: true,
                      disabled: !state.keyInIgnition,
                    })}
                    className={`px-1.5 py-0.5 min-h-[20px] sm:min-h-[22px] rounded text-[9px] sm:text-[9.5px] font-mono-tabular font-semibold transition-colors ${
                      active
                        ? pos === 'OFF'
                          ? 'bg-slate-600/50 text-white'
                          : 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                        : 'text-slate-500 hover:text-slate-300 disabled:opacity-40'
                    }`}
                  >
                    {pos}
                  </button>
                );
              })}
            </div>

            <div className="text-[9.5px] sm:text-[10px] font-medium leading-tight mt-0.5 sm:mt-1 min-w-0">
              {!state.keyInIgnition ? (
                <span className="text-slate-400 block truncate">Insert key to start</span>
              ) : !state.isRunning && state.batteryTooLow && state.jumpStartTimer <= 0 ? (
                <span className="text-red-400 font-semibold block truncate">
                  Low {state.batteryVoltage.toFixed(1)}V · Jump start
                </span>
              ) : !state.isRunning && state.jumpStartTimer > 0 ? (
                <span className="text-emerald-300 font-semibold block truncate">
                  13.8V Boost ({Math.ceil(state.jumpStartTimer)}s) →
                </span>
              ) : state.isCranking ? (
                <span className={`block truncate font-semibold ${state.glowPlugWarnFlash ? 'text-red-300' : 'text-amber-300'}`}>
                  {state.glowPlugWarnFlash
                    ? 'Too cold! Cycle OFF→ON'
                    : `Cranking ${Math.round(Math.min(1, state.crankProgress) * 100)}%`}
                </span>
              ) : state.isRunning ? (
                <span className="text-emerald-300 font-semibold block truncate">Engine Running</span>
              ) : state.transmissionType === 'DSG6' && state.glowPlugActive ? (
                <div className="space-y-0.5">
                  <span className="text-amber-300 font-semibold block truncate">
                    Glow {state.glowPlugCyclesDone + 1}/{state.glowPlugCyclesNeeded} ·{' '}
                    {Math.max(0, (1 - state.glowPlugProgress) * state.glowPlugCycleSec).toFixed(1)}s
                  </span>
                  <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-none"
                      style={{ width: `${Math.round(state.glowPlugProgress * 100)}%` }}
                    />
                  </div>
                </div>
              ) : state.transmissionType === 'DSG6' && state.ignition === 'ON' && !state.glowPlugReadyToCrank ? (
                <span className="text-orange-300 font-semibold block truncate">
                  Cycle OFF→ON ({state.glowPlugCyclesDone}/{state.glowPlugCyclesNeeded})
                </span>
              ) : state.transmissionType === 'DSG6' && state.ignition === 'ON' && state.glowPlugReadyToCrank ? (
                <span className="text-emerald-300 font-semibold block truncate">
                  Safe to Start — Turn →
                </span>
              ) : (
                <span className="text-sky-200/90 block truncate">Drag key right →</span>
              )}
            </div>
          </div>

          {/* Right: Chrome Ignition Key Barrel SVG */}
          <div className={`relative shrink-0 ${compact ? 'w-9 h-9 sm:w-12 sm:h-12' : 'w-[58px] h-[58px]'}`}>
            <svg viewBox="0 0 88 88" className="w-full h-full">
              {/* Outer Chrome Collar */}
              <circle
                cx="44"
                cy="46"
                r="29"
                fill="#1d222c"
                stroke="#64748b"
                strokeWidth="2.4"
              />
              <circle
                cx="44"
                cy="46"
                r="24"
                fill="#0d1016"
                stroke="#334155"
                strokeWidth="1.2"
              />

              {/* Arc Detent Ticks (OFF / ACC / ON / START) */}
              {[
                { label: 'L', deg: -54, active: state.keyInIgnition && state.ignition === 'OFF' },
                { label: 'A', deg: -18, active: state.keyInIgnition && state.ignition === 'ACC' },
                { label: 'O', deg: 18, active: state.keyInIgnition && state.ignition === 'ON' },
                { label: 'S', deg: 56, active: state.keyInIgnition && state.ignition === 'START', start: true },
              ].map((tick) => {
                const rad = ((tick.deg - 90) * Math.PI) / 180;
                const tx = 44 + Math.cos(rad) * 35.5;
                const ty = 46 + Math.sin(rad) * 35.5;
                return (
                  <text
                    key={tick.label}
                    x={tx}
                    y={ty + 2.5}
                    textAnchor="middle"
                    fontSize="7.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    fill={
                      tick.active
                        ? tick.start
                          ? '#fbbf24'
                          : '#38bdf8'
                        : tick.start
                        ? '#94a3b8'
                        : '#64748b'
                    }
                  >
                    {tick.label}
                  </text>
                );
              })}

              {/* Center Brass Rotor + Keyhole */}
              <g transform={`rotate(${state.keyInIgnition ? displayAngle : -54} 44 46)`}>
                <circle cx="44" cy="46" r="16" fill="#272e3a" stroke="#475569" strokeWidth="1.4" />
                {/* Key Slot */}
                <rect x="41.5" y="33" width="5" height="26" rx="1.5" fill="#07090d" stroke="#64748b" strokeWidth="0.7" />

                {/* Inserted Key Fob Head Grip (sticks out along cylinder axis) */}
                {state.keyInIgnition && (
                  <g>
                    <rect
                      x="34"
                      y="26"
                      width="20"
                      height="38"
                      rx="5"
                      fill="#14171f"
                      stroke={state.ignition === 'START' ? '#fbbf24' : '#94a3b8'}
                      strokeWidth="1.6"
                    />
                    <line x1="44" y1="29" x2="44" y2="61" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
                    <circle cx="44" cy="56" r="2.2" fill="#090b0f" stroke="#64748b" strokeWidth="0.9" />
                  </g>
                )}
              </g>
            </svg>
          </div>
        </div>
      </div>

      {/* FLOATING DRAGGED KEY OVERLAY */}
      {draggingKey && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            left: draggingKey.x - 36,
            top: draggingKey.y - 16,
          }}
        >
          <svg viewBox="0 0 88 32" className="w-20 h-8 drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]">
            <path
              d="M42 13 H82 L86 16 L82 19 H76 V17 H72 V19 H65 V17 H59 V19 H42 Z"
              fill="#e2e8f0"
              stroke="#64748b"
              strokeWidth="1"
            />
            <rect x="4" y="4" width="40" height="24" rx="8" fill="#181b22" stroke="#38bdf8" strokeWidth="1.4" />
            <circle cx="11" cy="16" r="2.6" fill="#090b0f" stroke="#64748b" strokeWidth="1" />
            <ellipse cx="26" cy="16" rx="7" ry="4.5" fill="none" stroke="#94a3b8" strokeWidth="1" />
          </svg>
        </div>
      )}
    </div>
  );
};
