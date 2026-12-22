import React, { useRef, useState } from 'react';
import {
  EngineVariant,
  GearSelector,
  ManualControlMode,
  SimulatorState,
} from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { instantPointerButton } from '../utils/pointerControls';

interface BikeControlsProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  manualControlMode: ManualControlMode;
  onSelectGear: (gear: GearSelector) => void;
  onPaddleShift: (dir: -1 | 1) => void;
  onThrottleChange: (val: number) => void;
  onBrakeChange: (val: number) => void;
  onClutchChange: (val: number) => void;
  onToggleBrakeHold: () => void;
  variant?: 'cockpit' | 'drive3d';
  compact?: boolean;
}

export const BikeControls: React.FC<BikeControlsProps> = ({
  state,
  engineVariant,
  manualControlMode,
  onSelectGear,
  onPaddleShift,
  onThrottleChange,
  onBrakeChange,
  onClutchChange,
  onToggleBrakeHold,
  variant = 'cockpit',
  compact = false,
}) => {
  const spec = getEngineSpec(engineVariant);
  const is4Mt = state.transmissionType === '4MT';
  const isClutchMode = manualControlMode === 'CLUTCH';
  const maxGear = is4Mt ? 4 : 6;
  const isCd70 = engineVariant === 'CD70-SINGLE';

  const twistRef = useRef<HTMLDivElement | null>(null);
  const brakeRef = useRef<HTMLDivElement | null>(null);
  const clutchRef = useRef<HTMLDivElement | null>(null);
  const footRef = useRef<HTMLDivElement | null>(null);

  const activeTwistPtr = useRef<number | null>(null);
  const activeBrakePtr = useRef<number | null>(null);
  const activeClutchPtr = useRef<number | null>(null);
  const footDragRef = useRef<{ ptrId: number; startY: number; triggered: boolean } | null>(null);

  const [clutchHold, setClutchHold] = useState(false);
  const [footKickAnim, setFootKickAnim] = useState<0 | 1 | -1>(0);
  const footAnimTimerRef = useRef<number | null>(null);

  const triggerFootKick = (dir: -1 | 1) => {
    setFootKickAnim(dir);
    onPaddleShift(dir);
    if (footAnimTimerRef.current !== null) {
      window.clearTimeout(footAnimTimerRef.current);
    }
    footAnimTimerRef.current = window.setTimeout(() => {
      setFootKickAnim(0);
      footAnimTimerRef.current = null;
    }, 150);
  };

  // Twist-Grip Throttle: slide UP (or roll wrist back toward rider) = 0% -> 100%
  const updateTwistFromClientY = (el: HTMLDivElement | null, clientY: number) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const val = Math.max(0.05, Math.min(1, (rel - 0.06) / 0.86));
    onThrottleChange(val);
  };

  // Pull-Down Hand Brake Lever: pull DOWN from top release (0%) down toward grip bar (100%)
  const updatePullLeverFromClientY = (
    el: HTMLDivElement | null,
    clientY: number,
    cb: (v: number) => void,
    minVal: number
  ) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = (clientY - rect.top) / Math.max(1, rect.height);
    const val = Math.max(minVal, Math.min(1, (rel - 0.08) / 0.82));
    cb(val);
  };

  const twistHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      activeTwistPtr.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      updateTwistFromClientY(twistRef.current, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeTwistPtr.current !== e.pointerId) return;
      e.stopPropagation();
      updateTwistFromClientY(twistRef.current, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeTwistPtr.current !== e.pointerId) return;
      e.stopPropagation();
      activeTwistPtr.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onThrottleChange(0);
    },
    onPointerCancel: () => {
      activeTwistPtr.current = null;
      onThrottleChange(0);
    },
    onLostPointerCapture: () => {
      activeTwistPtr.current = null;
      onThrottleChange(0);
    },
  };

  const brakeLeverHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      activeBrakePtr.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      updatePullLeverFromClientY(brakeRef.current, e.clientY, onBrakeChange, 0.15);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeBrakePtr.current !== e.pointerId) return;
      e.stopPropagation();
      updatePullLeverFromClientY(brakeRef.current, e.clientY, onBrakeChange, 0.15);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeBrakePtr.current !== e.pointerId) return;
      e.stopPropagation();
      activeBrakePtr.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onBrakeChange(0);
    },
    onPointerCancel: () => {
      activeBrakePtr.current = null;
      onBrakeChange(0);
    },
    onLostPointerCapture: () => {
      activeBrakePtr.current = null;
      onBrakeChange(0);
    },
  };

  const clutchLeverHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (clutchHold) setClutchHold(false);
      activeClutchPtr.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      updatePullLeverFromClientY(clutchRef.current, e.clientY, onClutchChange, 0.08);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeClutchPtr.current !== e.pointerId) return;
      e.stopPropagation();
      updatePullLeverFromClientY(clutchRef.current, e.clientY, onClutchChange, 0.08);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeClutchPtr.current !== e.pointerId) return;
      e.stopPropagation();
      activeClutchPtr.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onClutchChange(0);
    },
    onPointerCancel: () => {
      activeClutchPtr.current = null;
      onClutchChange(0);
    },
    onLostPointerCapture: () => {
      activeClutchPtr.current = null;
      if (!clutchHold) onClutchChange(0);
    },
  };

  const toggleClutchHold = () => {
    const next = !clutchHold;
    setClutchHold(next);
    onClutchChange(next ? 1 : 0);
  };

  const isDrive3D = variant === 'drive3d';
  const isNeutral = state.actualGear === 0 || state.gearSelector === 'N';
  const twistDeg = Math.round(state.throttle * 78);
  const twistStripOffsetPx = Math.round(state.throttle * 34);
  const brakeLeverTravelPct = Math.round(state.brake * 100);
  const clutchLeverTravelPct = Math.round(state.clutch * 100);

  // Subtle vibration shake when engine revs high or under heavy braking
  const throtAmp = state.isRunning && state.throttle > 0.05 ? state.throttle * 1.4 : 0;
  const nowTs = throtAmp > 0 ? performance.now() : 0;
  const gripVibTransform =
    throtAmp > 0.05
      ? `translate3d(${(Math.sin(nowTs * 0.11) * throtAmp).toFixed(2)}px, ${(Math.cos(nowTs * 0.14) * throtAmp).toFixed(2)}px, 0)`
      : undefined;

  const gearList: GearSelector[] = Array.from(
    { length: maxGear },
    (_, i) => String(i + 1) as GearSelector
  );
  const gearSequenceDots: GearSelector[] = is4Mt
    ? ['N', '1', '2', '3', '4']
    : ['1', 'N', ...gearList.slice(1)];

  // Render helper: Foot-operated sequential/rotary shifter peg
  const renderFootShifter = (tight: boolean) => (
    <div
      className={`h-full min-h-0 flex flex-col justify-between rounded-xl border ${
        isDrive3D
          ? 'bg-slate-950/80 border-white/[0.14] backdrop-blur-md p-1.5'
          : 'tex-console-panel border-white/[0.1] p-1.5 sm:p-2'
      }`}
    >
      {/* Top gear strip + Neutral lamp */}
      <div className="flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-0.5 flex-wrap">
          {gearSequenceDots.map((g) => {
            const active = state.gearSelector === g;
            const isN = g === 'N';
            return (
              <button
                key={g}
                type="button"
                {...instantPointerButton(() => {
                  if (isN || Math.abs(state.speedKmh) < 25) {
                    onSelectGear(g);
                  }
                })}
                className={`min-w-[17px] sm:min-w-[20px] h-[18px] sm:h-[20px] px-1 rounded text-[9px] sm:text-[10px] font-mono-tabular font-bold border transition-colors cursor-pointer touch-none ${
                  active
                    ? isN
                      ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                      : 'bg-sky-500/30 border-sky-400 text-sky-100'
                    : isN
                    ? 'bg-emerald-950/35 border-emerald-500/30 text-emerald-400/75'
                    : 'bg-black/45 border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
                title={isN ? 'Neutral' : `Gear ${g}`}
              >
                {g}
              </button>
            );
          })}
        </div>
        <span
          className={`font-mono-tabular font-extrabold ${
            tight ? 'text-xs' : 'text-sm sm:text-base'
          } ${isNeutral ? 'text-emerald-400' : 'text-amber-300'}`}
        >
          {state.gearSelector}
        </span>
      </div>

      {/* Tactile Foot Peg Mechanism (Swipe or Tap Up / Down) */}
      <div
        ref={footRef}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          footDragRef.current = { ptrId: e.pointerId, startY: e.clientY, triggered: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = footDragRef.current;
          if (!d || d.ptrId !== e.pointerId || d.triggered) return;
          const dy = e.clientY - d.startY;
          if (Math.abs(dy) >= 16) {
            d.triggered = true;
            triggerFootKick(dy < 0 ? 1 : -1);
          }
        }}
        onPointerUp={(e) => {
          const d = footDragRef.current;
          if (!d || d.ptrId !== e.pointerId) return;
          if (!d.triggered) {
            const rect = e.currentTarget.getBoundingClientRect();
            const isUpper = e.clientY < rect.top + rect.height * 0.5;
            triggerFootKick(isUpper ? 1 : -1);
          }
          footDragRef.current = null;
        }}
        onPointerCancel={() => {
          footDragRef.current = null;
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex-1 min-h-0 my-1 rounded-lg bg-gradient-to-b from-slate-900/90 via-slate-950 to-slate-900/90 border border-white/[0.1] touch-none select-none cursor-pointer flex flex-col justify-between overflow-hidden"
        title="Foot Gear Shifter: Tap or kick UP to upshift, DOWN to downshift (no reverse)"
      >
        {/* Top Upshift Toe Zone */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            triggerFootKick(1);
          }}
          className="relative z-10 w-full flex-1 flex items-center justify-between px-2 text-left hover:bg-sky-500/10 active:bg-sky-500/20 transition-colors cursor-pointer touch-none"
        >
          <span className="text-[10px] sm:text-[11px] font-bold text-sky-300 uppercase tracking-wider">
            ↑ Up {is4Mt && isNeutral ? '(1)' : ''}
          </span>
          <span className="text-[9px] font-mono-tabular text-slate-400">
            {isCd70 ? 'Toe/Heel' : 'Toe Lift'}
          </span>
        </button>

        {/* Animated Metallic Pivoting Foot Lever Visual */}
        <div className="pointer-events-none px-2 py-0.5 flex items-center justify-center relative">
          <div className="w-full h-5 flex items-center justify-center relative">
            {/* Pivot bolt on left */}
            <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-slate-300 to-slate-600 border border-slate-200/60 shadow shrink-0 z-10" />
            {/* Pivoting arm + rubber toe peg */}
            <div
              className="flex-1 flex items-center transition-transform duration-100 origin-left -ml-1"
              style={{
                transform: `rotate(${footKickAnim === 1 ? -14 : footKickAnim === -1 ? 14 : 0}deg)`,
              }}
            >
              <div className="flex-1 h-2 bg-gradient-to-r from-slate-400 via-slate-200 to-slate-400 rounded-r-full shadow-inner" />
              <div className="w-6 h-3.5 rounded bg-gradient-to-b from-zinc-700 to-zinc-950 border border-white/20 flex flex-col justify-center items-center gap-0.5 shadow">
                <span className="w-4 h-[1px] bg-slate-400/50" />
                <span className="w-4 h-[1px] bg-slate-400/50" />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Downshift Foot Zone */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            triggerFootKick(-1);
          }}
          className="relative z-10 w-full flex-1 flex items-center justify-between px-2 text-left hover:bg-amber-500/10 active:bg-amber-500/20 transition-colors cursor-pointer touch-none"
        >
          <span className="text-[10px] sm:text-[11px] font-bold text-amber-300 uppercase tracking-wider">
            ↓ Down
          </span>
          <span className="text-[9px] font-mono-tabular text-slate-400">
            {isCd70 ? '4-Spd' : 'No Rev'}
          </span>
        </button>
      </div>

      {/* Footer note */}
      {!tight && (
        <div className="flex items-center justify-between text-[9px] font-mono-tabular text-slate-400 px-0.5 shrink-0">
          <span>{spec.transmissionLabel}</span>
          <span>Foot Shift [ ]</span>
        </div>
      )}
    </div>
  );

  // Render helper: Pull-Down Hand Lever (Front Brake or Clutch)
  const renderPullDownLever = (
    kind: 'brake' | 'clutch',
    value: number,
    refObj: React.RefObject<HTMLDivElement | null>,
    handlers: typeof brakeLeverHandlers,
    tight: boolean
  ) => {
    const isBrake = kind === 'brake';
    const pct = isBrake ? brakeLeverTravelPct : clutchLeverTravelPct;
    const leverTiltDeg = Math.round(value * 24);
    const leverDropPx = Math.round(value * (tight ? 28 : 42));
    return (
      <div className="h-full min-h-0 flex flex-col gap-1 min-w-0">
        {isBrake ? (
          <button
            type="button"
            {...instantPointerButton(onToggleBrakeHold)}
            className={`touch-none min-h-[22px] sm:min-h-[26px] shrink-0 rounded-lg text-[9px] sm:text-[10.5px] font-semibold border transition-colors cursor-pointer px-1.5 whitespace-nowrap ${
              state.brakeHold
                ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                : isDrive3D
                ? 'bg-slate-950/80 border-white/[0.14] text-slate-300 hover:text-white'
                : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
            }`}
          >
            {state.brakeHold ? 'Brake Hold: ON' : 'Brake Hold'}
          </button>
        ) : (
          <button
            type="button"
            {...instantPointerButton(toggleClutchHold)}
            className={`touch-none min-h-[22px] sm:min-h-[26px] shrink-0 rounded-lg text-[9px] sm:text-[10.5px] font-semibold border transition-colors cursor-pointer px-1.5 whitespace-nowrap ${
              clutchHold
                ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                : isDrive3D
                ? 'bg-slate-950/80 border-white/[0.14] text-slate-300 hover:text-white'
                : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
            }`}
          >
            {clutchHold ? 'Clutch Hold [C]' : 'Hold [C]'}
          </button>
        )}

        <div
          ref={refObj}
          {...handlers}
          onContextMenu={(e) => e.preventDefault()}
          role="slider"
          aria-label={isBrake ? 'Handlebar front brake lever' : 'Handlebar clutch lever'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          tabIndex={0}
          className={`flex-1 min-h-0 relative rounded-xl border-2 overflow-hidden touch-none select-none cursor-ns-resize flex flex-col justify-between p-1.5 sm:p-2 ${
            isDrive3D ? 'bg-slate-950/85 backdrop-blur-md' : 'tex-rubber-pedal'
          } ${
            value > 0.12
              ? isBrake
                ? 'border-red-500/80'
                : 'border-amber-400/80'
              : 'border-[#333945] hover:border-slate-500'
          }`}
        >
          {/* Pull-down progress fill from top perch downward toward grip */}
          <div
            className={`absolute inset-x-0 top-0 transition-none pointer-events-none ${
              isBrake
                ? 'bg-gradient-to-b from-red-600/40 via-red-500/25 to-transparent'
                : 'bg-gradient-to-b from-amber-500/35 via-amber-400/20 to-transparent'
            }`}
            style={{ height: `${pct}%` }}
          />

          {/* Top Bar Perch */}
          <div className="relative z-10 flex items-center justify-between border-b border-white/[0.08] pb-0.5">
            <span
              className={`text-[9px] sm:text-[11px] font-semibold ${
                isBrake ? 'text-red-300' : 'text-amber-300'
              }`}
            >
              {isBrake ? 'Brake Lever' : 'Clutch Lever'}
            </span>
            <span
              className={`font-mono-tabular text-[10px] sm:text-xs font-bold ${
                isBrake ? 'text-red-300' : 'text-amber-200'
              }`}
            >
              {pct}%
            </span>
          </div>

          {/* Pivoting Forged Alloy Lever Arm Visual */}
          <div className="relative z-10 my-auto flex flex-col items-center justify-center pointer-events-none px-1">
            <div
              className="w-full flex items-center transition-transform duration-75"
              style={{
                transform: `translateY(${leverDropPx * 0.45}px) rotate(${leverTiltDeg}deg)`,
              }}
            >
              {/* Perch mount */}
              <div className="w-3 h-4 rounded-sm bg-gradient-to-b from-zinc-600 to-zinc-800 border border-white/25 shrink-0" />
              {/* Curved brushed alloy blade */}
              <div
                className={`flex-1 h-2.5 rounded-r-full shadow-md border border-white/30 ${
                  value > 0.15
                    ? isBrake
                      ? 'bg-gradient-to-r from-slate-200 via-red-200 to-slate-100'
                      : 'bg-gradient-to-r from-slate-200 via-amber-100 to-slate-100'
                    : 'bg-gradient-to-r from-slate-300 via-slate-100 to-slate-300'
                }`}
              />
              {/* Ball end */}
              <div className="w-3.5 h-3.5 rounded-full bg-slate-200 border border-slate-500 -ml-1 shadow shrink-0" />
            </div>

            <div className="mt-2 text-center">
              <div className="text-[10px] sm:text-xs font-semibold text-slate-200">
                {value > 0.12
                  ? isBrake
                    ? 'Pulling Brake'
                    : 'Clutch Disengaged'
                  : 'Pull ↓ to Squeeze'}
              </div>
              {!tight && (
                <div className="text-[9.5px] text-slate-400">
                  {isBrake ? 'Hold & drag down · [S]' : 'Pull down · [C]'}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Handlebar Grip Stopper */}
          <div className="relative z-10 flex items-center justify-between border-t border-white/[0.08] pt-0.5">
            <span className="text-[8.5px] sm:text-[10px] text-slate-400">Pull Down</span>
            <span
              className={`font-mono-tabular text-[8.5px] sm:text-[10px] ${
                isBrake ? 'text-red-300/80' : 'text-amber-300/80'
              }`}
            >
              100%
            </span>
          </div>
        </div>
      </div>
    );
  };

  // Render helper: Handlebar Twist-Grip Roll Throttle
  const renderTwistThrottle = (tight: boolean) => {
    const pct = Math.round(state.throttle * 100);
    return (
      <div className="h-full min-h-0 flex flex-col gap-1 min-w-0">
        {!isDrive3D && (
          <div className="min-h-[22px] sm:min-h-[26px] shrink-0 flex items-center justify-between px-1.5 rounded-lg bg-black/35 border border-white/[0.08] text-[9px] sm:text-[10.5px]">
            <span className="font-semibold text-sky-300">Twist Grip</span>
            <span className="font-mono-tabular text-slate-300">{twistDeg}° roll</span>
          </div>
        )}
        <div
          ref={twistRef}
          {...twistHandlers}
          onContextMenu={(e) => e.preventDefault()}
          role="slider"
          aria-label="Motorcycle handlebar twist throttle"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          tabIndex={0}
          style={gripVibTransform ? { transform: gripVibTransform, willChange: 'transform' } : undefined}
          className={`flex-1 min-h-0 relative rounded-xl border-2 overflow-hidden touch-none select-none cursor-ns-resize flex flex-col justify-between p-1.5 sm:p-2 ${
            isDrive3D ? 'bg-slate-950/85 backdrop-blur-md' : 'tex-rubber-pedal'
          } ${
            state.throttle > 0.85
              ? 'border-amber-400/85'
              : state.throttle > 0.05
              ? 'border-sky-400/75'
              : 'border-[#333945] hover:border-slate-500'
          }`}
        >
          {/* Roll intensity glow fill */}
          <div
            className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
              state.throttle > 0.85
                ? 'bg-gradient-to-t from-sky-500/35 via-amber-500/25 to-red-500/30'
                : 'bg-gradient-to-t from-sky-500/30 to-sky-400/10'
            }`}
            style={{ height: `${pct}%` }}
          />

          <div className="relative z-10 flex items-center justify-between border-b border-dashed border-amber-400/40 pb-0.5">
            <span className="text-[9px] sm:text-[11px] font-bold text-amber-300/90">
              WOT ↻
            </span>
            <span className="font-mono-tabular text-[10px] sm:text-xs font-bold text-sky-300">
              {pct}%
            </span>
          </div>

          {/* Cylindrical Rolling Handlebar Rubber Tube */}
          <div className="relative z-10 my-auto flex flex-col items-center justify-center pointer-events-none px-0.5">
            <div className="w-full max-w-[120px] h-14 sm:h-16 rounded-xl bg-gradient-to-b from-zinc-600 via-zinc-900 to-zinc-700 border-2 border-zinc-500/70 shadow-[inset_0_4px_10px_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.6)] relative overflow-hidden flex items-center justify-between px-2">
              {/* Steel bar-end cap + throttle collar */}
              <div className="w-2.5 h-full -ml-2 bg-gradient-to-r from-slate-300 to-slate-500 border-r border-slate-700 shrink-0" />
              {/* Knurled rolling ribs shifting upward smoothly as grip twists */}
              <div
                className="flex-1 h-[180%] flex flex-col justify-around py-1 px-1 transition-none"
                style={{
                  transform: `translateY(${-twistStripOffsetPx}px)`,
                }}
              >
                {Array.from({ length: 9 }, (_, idx) => (
                  <div
                    key={idx}
                    className={`w-full h-1 rounded-full ${
                      idx % 3 === 1 ? 'bg-sky-400/55' : 'bg-zinc-600/80'
                    }`}
                  />
                ))}
              </div>
              <div className="w-2 h-full -mr-2 bg-gradient-to-l from-slate-400 to-slate-700 border-l border-black/50 shrink-0" />
            </div>

            <span className="mt-1.5 font-display text-[11px] sm:text-xs font-semibold text-slate-100 leading-tight text-center">
              Twist Throttle
            </span>
            {!tight && (
              <span className="text-[9.5px] text-slate-400 text-center">
                Roll ↑ · [W]
              </span>
            )}
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/[0.08] pt-0.5">
            <span className="text-[8.5px] sm:text-[10px] text-slate-400">Idle</span>
            <span className="font-mono-tabular text-[8.5px] sm:text-[10px] text-slate-400">
              0°
            </span>
          </div>
        </div>
      </div>
    );
  };

  if (isDrive3D) {
    return (
      <div
        className={`pointer-events-auto grid gap-1.5 h-full min-h-0 ${
          isClutchMode
            ? 'grid-cols-[98px_86px_86px_94px] sm:grid-cols-[120px_102px_102px_112px]'
            : 'grid-cols-[106px_96px_102px] sm:grid-cols-[128px_112px_120px]'
        }`}
      >
        {renderFootShifter(true)}
        {isClutchMode && renderPullDownLever('clutch', state.clutch, clutchRef, clutchLeverHandlers, true)}
        {renderPullDownLever('brake', state.brake, brakeRef, brakeLeverHandlers, true)}
        {renderTwistThrottle(true)}
      </div>
    );
  }

  return (
    <div
      className={`grid gap-1.5 sm:gap-2.5 h-full min-h-0 ${
        compact
          ? isClutchMode
            ? 'grid-cols-[minmax(0,30fr)_minmax(0,22fr)_minmax(0,23fr)_minmax(0,25fr)]'
            : 'grid-cols-[minmax(0,34fr)_minmax(0,32fr)_minmax(0,34fr)]'
          : isClutchMode
          ? 'grid-cols-12'
          : 'grid-cols-12'
      }`}
    >
      <div className={compact ? 'min-w-0 h-full min-h-0' : isClutchMode ? 'col-span-4 min-w-0 h-full' : 'col-span-4 min-w-0 h-full'}>
        {renderFootShifter(compact)}
      </div>
      {isClutchMode && (
        <div className={compact ? 'min-w-0 h-full min-h-0' : 'col-span-2 min-w-0 h-full'}>
          {renderPullDownLever('clutch', state.clutch, clutchRef, clutchLeverHandlers, compact)}
        </div>
      )}
      <div className={compact ? 'min-w-0 h-full min-h-0' : isClutchMode ? 'col-span-3 min-w-0 h-full' : 'col-span-4 min-w-0 h-full'}>
        {renderPullDownLever('brake', state.brake, brakeRef, brakeLeverHandlers, compact)}
      </div>
      <div className={compact ? 'min-w-0 h-full min-h-0' : isClutchMode ? 'col-span-3 min-w-0 h-full' : 'col-span-4 min-w-0 h-full'}>
        {renderTwistThrottle(compact)}
      </div>
    </div>
  );
};
