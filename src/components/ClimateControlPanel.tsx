import React, { useEffect, useRef, useState } from 'react';
import {
  Fan,
  Flame,
  RefreshCw,
  Snowflake,
  Thermometer,
  Wind,
} from 'lucide-react';
import { EngineVariant, HvacVentMode, SimulatorState } from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { instantPointerButton, pointerRangeProps } from '../utils/pointerControls';

/** Tracks discrete step changes on a dial value so CSS detent animations replay cleanly only when adjusted */
function useDialStepAnimation(value: number, epsilon = 0.05) {
  const prevRef = useRef<number>(value);
  const [anim, setAnim] = useState<{ seq: number; dir: 'up' | 'down' | null }>({
    seq: 0,
    dir: null,
  });

  useEffect(() => {
    const diff = value - prevRef.current;
    if (Math.abs(diff) > epsilon) {
      prevRef.current = value;
      setAnim((prev) => ({
        seq: prev.seq + 1,
        dir: diff > 0 ? 'up' : 'down',
      }));
    }
  }, [value, epsilon]);

  return {
    stepKey: anim.seq,
    animClass:
      anim.dir === 'up'
        ? 'animate-hvac-up'
        : anim.dir === 'down'
        ? 'animate-hvac-down'
        : '',
  };
}

/** Miniature physical knurled rotary knob indicator that smoothly rotates with dial angle */
const MiniRotaryKnob: React.FC<{
  fraction: number; // 0..1
  size?: number;
  accentColor?: string;
  dimmed?: boolean;
}> = ({ fraction, size = 16, accentColor = 'currentColor', dimmed = false }) => {
  const clamped = Math.max(0, Math.min(1, fraction));
  const angleDeg = -135 + clamped * 270;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className={`shrink-0 transition-opacity duration-150 ${dimmed ? 'opacity-25' : 'opacity-90'}`}
      aria-hidden="true"
    >
      <circle
        cx="10"
        cy="10"
        r="8.2"
        fill="rgba(0,0,0,0.35)"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <g
        style={{
          transform: `rotate(${angleDeg.toFixed(1)}deg)`,
          transformOrigin: '10px 10px',
          transition: 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <circle cx="10" cy="10" r="5.5" fill="rgba(255,255,255,0.08)" />
        <line
          x1="10"
          y1="9.5"
          x2="10"
          y2="3.2"
          stroke={accentColor}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
};

interface ClimateControlPanelProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  ambientTempC: number;
  compactMobile?: boolean;
  onToggleAc: () => void;
  onToggleAuto: () => void;
  onStepTemp: (deltaC: number) => void;
  onSetTempExact?: (tempC: number) => void;
  onStepFan: (delta: number) => void;
  onSetFanExact?: (level: number) => void;
  onCycleVentMode: () => void;
  onSetVentMode?: (mode: HvacVentMode) => void;
  onSetFrontDefrost?: () => void;
  onToggleRearDefrost?: () => void;
  onToggleRecirc: () => void;
  onSetRecircExact?: (recirc: boolean) => void;
  onToggleOutsideTemp: () => void;
  onTurnOff: () => void;
  onMaxAc?: () => void;
}

function formatTempReadout(tempC: number, withUnit = false): string {
  if (tempC <= 16.2) return 'COLD';
  if (tempC >= 31.8) return 'HOT';
  return withUnit ? `${tempC.toFixed(1)}°` : `${tempC.toFixed(1)}`;
}

function formatVentShort(mode: HvacVentMode): string {
  switch (mode) {
    case 'FACE':
      return 'FACE';
    case 'BI_LEVEL':
      return 'BI-LVL';
    case 'FOOT':
      return 'FOOT';
    case 'DEFROST':
      return 'DEF';
  }
}

/** Authentic Toyota Premio seated-person airflow direction glyph */
const PremioAirflowIcon: React.FC<{ mode: HvacVentMode }> = ({ mode }) => (
  <svg viewBox="0 0 26 22" className="w-5 h-4 shrink-0" aria-hidden="true">
    {/* Seated driver silhouette */}
    <circle cx="17.5" cy="5" r="2.1" fill="currentColor" />
    <path
      d="M16.5 8 L13.5 13 L13.5 17.5 M16.5 8 L18 13.5 L12 13.5 L10.5 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Windshield defrost arrow */}
    {mode === 'DEFROST' && (
      <path
        d="M5 6 L8.5 3.5 M6 4 L8.5 3.5 L8 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
    {/* Upper face arrow */}
    {(mode === 'FACE' || mode === 'BI_LEVEL') && (
      <path
        d="M5.5 9.5 L11.5 9.5 M9.5 7.8 L11.8 9.5 L9.5 11.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
    {/* Lower footwell arrow */}
    {(mode === 'FOOT' || mode === 'BI_LEVEL' || mode === 'DEFROST') && (
      <path
        d="M6 12.5 L6 16.5 L9.5 16.5 M8 15 L9.8 16.5 L8 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

/** Authentic car silhouette with Recirculate (loop inside) or Fresh (arrow from front) */
const PremioCarAirIcon: React.FC<{ recirculate: boolean; className?: string }> = ({
  recirculate,
  className = 'w-6 h-4',
}) => (
  <svg viewBox="0 0 28 16" className={className} aria-hidden="true">
    {/* Car profile */}
    <path
      d="M3 11.5 L3 8.5 L8 7.5 L12 4.2 L20.5 4.2 L24.5 7.8 L25 11.5 L22.5 11.5 A2 2 0 0 1 18.5 11.5 L10 11.5 A2 2 0 0 1 6 11.5 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <circle cx="8" cy="12" r="1.4" fill="currentColor" />
    <circle cx="20.5" cy="12" r="1.4" fill="currentColor" />
    {recirculate ? (
      <path
        d="M17.5 8.5 C17.5 6.8 13 6.8 13 8.6 C13 9.8 15.8 10 16.8 9.5 M14.2 7.2 L12.6 8.5 L14.4 9.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : (
      <path
        d="M1 7.2 L9.5 7.2 L13 9.2 M11.4 7.7 L13.4 9.3 L11.1 10.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

export const ClimateControlPanel: React.FC<ClimateControlPanelProps> = ({
  state,
  engineVariant,
  ambientTempC,
  compactMobile = false,
  onToggleAc,
  onToggleAuto,
  onStepTemp,
  onSetTempExact,
  onStepFan,
  onSetFanExact,
  onCycleVentMode,
  onSetVentMode,
  onSetFrontDefrost,
  onToggleRearDefrost,
  onToggleRecirc,
  onSetRecircExact,
  onToggleOutsideTemp,
  onTurnOff,
  onMaxAc,
}) => {
  const spec = getEngineSpec(engineVariant);
  const climate = spec.climate;
  const isPowered = state.ignition === 'ON' || state.ignition === 'START';
  const mainLightsOn =
    state.headlightMode === 'PARK' ||
    state.headlightMode === 'LOW' ||
    (state.headlightMode === 'AUTO' && isPowered);

  // Clock offset in minutes (for Premio H / M / :00 buttons)
  const [clockOffsetMin, setClockOffsetMin] = useState(0);
  const [clockNow, setClockNow] = useState(() => new Date());
  const [mobileExpanded, setMobileExpanded] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const adjustedDate = new Date(clockNow.getTime() + clockOffsetMin * 60000);
  const h12 = adjustedDate.getHours() % 12 || 12;
  const minsStr = String(adjustedDate.getMinutes()).padStart(2, '0');
  const clockText = `${h12}:${minsStr}`;

  const maxFan = climate.maxFanSteps;
  const hvacOn = isPowered && state.acFanSpeed > 0;
  const tempDialAnim = useDialStepAnimation(state.acSetTempC, 0.1);
  const rightTempDialAnim = useDialStepAnimation(state.acDualZoneRightC, 0.1);
  const fanDialAnim = useDialStepAnimation(state.acFanSpeed, 0.1);
  const tempNorm = Math.max(0, Math.min(1, (state.acSetTempC - 16) / 16));
  const rightTempNorm = Math.max(0, Math.min(1, (state.acDualZoneRightC - 16) / 16));
  const fanNorm = maxFan > 0 ? Math.max(0, Math.min(1, state.acFanSpeed / maxFan)) : 0;
  const isHotTheme =
    state.driverComfort === 'HOT_STRESS' || state.driverComfort === 'WARM';
  const isColdTheme =
    state.driverComfort === 'FREEZING' || state.driverComfort === 'COOL';
  const isFogTheme = state.driverComfort === 'FOGGED';

  const driverBadgeClass = isHotTheme
    ? state.driverComfort === 'HOT_STRESS'
      ? 'text-red-300 bg-red-500/20 border-red-400/50'
      : 'text-amber-300 bg-amber-500/15 border-amber-400/40'
    : isFogTheme
    ? 'text-cyan-200 bg-cyan-500/20 border-cyan-400/50'
    : isColdTheme
    ? state.driverComfort === 'FREEZING'
      ? 'text-sky-200 bg-sky-500/25 border-sky-400/55'
      : 'text-sky-300 bg-sky-500/15 border-sky-400/40'
    : 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35';

  const hvacRightChip = state.acCompressorEngaged
    ? {
        cls: 'bg-emerald-500/20 text-emerald-300',
        text: `COMP ON (${Math.round(state.ventAirTempC)}°) · T:${state.acTripCount}`,
        title: `A/C Compressor Engaged · Vent ${Math.round(state.ventAirTempC)}°C · Trips: ${state.acTripCount}`,
      }
    : state.heaterStatus === 'COLD_AIR'
    ? {
        cls: 'bg-sky-500/20 text-sky-300 border border-sky-400/35',
        text: `HTR COLD ${Math.round(state.ventAirTempC)}°`,
        title: `Heater ON but engine coolant (${Math.round(state.coolantTempC)}°C) < 40°C — blowing cold air until warm`,
      }
    : state.heaterStatus === 'WARMING'
    ? {
        cls: 'bg-amber-500/20 text-amber-300',
        text: `HTR WARM ${Math.round(state.ventAirTempC)}°`,
        title: `Heater core warming (${Math.round(state.coolantTempC)}°C coolant)`,
      }
    : state.heaterStatus === 'HEATING'
    ? {
        cls: 'bg-orange-500/25 text-orange-200 border border-orange-400/40',
        text: `HEATER ${Math.round(state.ventAirTempC)}°`,
        title: `Heater active — delivering ${Math.round(state.ventAirTempC)}°C warm air`,
      }
    : hvacOn && !state.acEnabled
    ? {
        cls: 'bg-white/[0.06] text-slate-300 border border-white/[0.08]',
        text:
          state.acSetTempC < 26
            ? `NO A/C · ${Math.round(state.ventAirTempC)}°`
            : `${state.acRecirculate ? 'RECIRC' : 'VENT'} ${Math.round(state.ventAirTempC)}°`,
        title:
          state.acSetTempC < 26
            ? `A/C OFF — Cannot cool below 26°C without A/C (${Math.round(state.ventAirTempC)}°C)`
            : `A/C OFF — ${state.acRecirculate ? 'Recirculating cabin air' : 'Outside vent air'} at ${Math.round(state.ventAirTempC)}°C`,
      }
    : {
        cls: 'text-slate-400',
        text: `COMP OFF · T:${state.acTripCount}`,
        title: `A/C Compressor Clutch Idle · Trips: ${state.acTripCount}`,
      };

  // Brand-specific illumination styles (buttons light up in OEM color when main lights are ON)
  const themeStyles = (() => {
    switch (climate.theme) {
      case 'premio-green':
        return {
          bezel: 'bg-[#101417] border-amber-700/40',
          lcd: isPowered
            ? mainLightsOn
              ? 'bg-[#6fa856] border-emerald-400/55 text-[#11240c] shadow-[inset_0_0_14px_rgba(74,222,128,0.45),0_0_10px_rgba(74,222,128,0.22)]'
              : 'bg-[#89a163] border-black/60 text-[#1d2b16] shadow-[inset_0_1px_4px_rgba(0,0,0,0.4)]'
            : 'bg-[#2a3023] border-black/70 text-[#2a3023]',
          btnLegend: mainLightsOn
            ? 'text-[#62f479] drop-shadow-[0_0_4px_rgba(74,222,128,0.65)]'
            : 'text-slate-200',
          btnActive: 'bg-emerald-500/25 border-emerald-400/65 text-emerald-200',
          btnIdle: 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white',
        };
      case 'vw-climatronic':
        return {
          bezel: 'bg-[#11131a] border-blue-500/25',
          lcd: isPowered
            ? 'bg-[#0a194a] border-blue-400/45 text-[#93c5fd] shadow-[inset_0_0_12px_rgba(59,130,246,0.28)]'
            : 'bg-[#0a0c14] border-white/[0.06] text-blue-950/60',
          btnLegend: mainLightsOn
            ? 'text-red-400 drop-shadow-[0_0_4px_rgba(248,113,113,0.6)]'
            : 'text-red-200/80',
          btnActive: 'bg-red-500/25 border-red-400/70 text-red-200',
          btnIdle: 'tex-abs-switch border-red-500/20 text-red-200/75 hover:text-red-100',
        };
      case 'ford-sync':
        return {
          bezel: 'bg-[#12161f] border-sky-400/25',
          lcd: isPowered
            ? 'bg-[#081726] border-sky-400/40 text-[#7dd3fc] shadow-[inset_0_0_10px_rgba(56,189,248,0.18)]'
            : 'bg-[#090d14] border-white/[0.06] text-sky-950/60',
          btnLegend: mainLightsOn
            ? 'text-sky-300 drop-shadow-[0_0_4px_rgba(56,189,248,0.55)]'
            : 'text-slate-300',
          btnActive: 'bg-sky-500/25 border-sky-400/70 text-sky-100',
          btnIdle: 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white',
        };
      case 'amg-thermatic':
        return {
          bezel: 'bg-[#15181e] border-slate-300/25',
          lcd: isPowered
            ? 'bg-[#111317] border-slate-400/35 text-slate-100 shadow-[inset_0_0_10px_rgba(255,255,255,0.08)]'
            : 'bg-[#0a0b0e] border-white/[0.06] text-slate-700',
          btnLegend: mainLightsOn ? 'text-amber-200' : 'text-slate-300',
          btnActive: 'bg-amber-500/25 border-amber-400/65 text-amber-100',
          btnIdle: 'tex-abs-switch border-white/[0.12] text-slate-300 hover:text-white',
        };
      case 'bmw-ihka':
      case 'gtr-mfd':
      case 'supra-amber':
        return {
          bezel: 'bg-[#131110] border-orange-500/25',
          lcd: isPowered
            ? 'bg-[#1c0c04] border-orange-500/45 text-[#ff8b3d] shadow-[inset_0_0_12px_rgba(249,115,22,0.2)]'
            : 'bg-[#0d0907] border-white/[0.06] text-orange-950/60',
          btnLegend: mainLightsOn
            ? 'text-[#ff8b3d] drop-shadow-[0_0_4px_rgba(249,115,22,0.55)]'
            : 'text-slate-300',
          btnActive: 'bg-orange-500/25 border-orange-400/70 text-orange-200',
          btnIdle: 'tex-abs-switch border-orange-500/20 text-slate-300 hover:text-orange-100',
        };
      case 'sti-crimson':
        return {
          bezel: 'bg-[#161013] border-red-500/25',
          lcd: isPowered
            ? 'bg-[#1f090e] border-red-500/45 text-[#fb7185] shadow-[inset_0_0_10px_rgba(244,63,94,0.2)]'
            : 'bg-[#0e080a] border-white/[0.06] text-red-950/60',
          btnLegend: mainLightsOn
            ? 'text-rose-400 drop-shadow-[0_0_4px_rgba(244,63,94,0.55)]'
            : 'text-slate-300',
          btnActive: 'bg-red-500/25 border-red-400/70 text-red-100',
          btnIdle: 'tex-abs-switch border-red-500/20 text-slate-300 hover:text-white',
        };
      case 'toyota-corolla-orange':
        return {
          bezel: mainLightsOn
            ? 'bg-[#17181d] border-[#ff7b18]/50'
            : 'bg-[#17181d] border-slate-400/25',
          lcd: isPowered
            ? mainLightsOn
              ? 'bg-[#1e0d04] border-[#ff7b18]/55 text-[#ff8b30] shadow-[inset_0_0_12px_rgba(255,123,24,0.28)]'
              : 'bg-[#11151d] border-slate-500/35 text-slate-200'
            : mainLightsOn
            ? 'bg-[#180b04] border-[#ff7b18]/35 text-[#ff7b18]/75'
            : 'bg-[#0c0e13] border-white/[0.06] text-slate-600',
          btnLegend: mainLightsOn
            ? 'text-[#ff8b30] drop-shadow-[0_0_5px_rgba(255,123,24,0.65)]'
            : 'text-slate-200',
          btnActive: mainLightsOn
            ? 'bg-orange-500/25 border-[#ff7b18]/75 text-orange-100'
            : 'bg-sky-500/20 border-sky-400/60 text-sky-100',
          btnIdle: mainLightsOn
            ? 'tex-abs-switch border-[#ff7b18]/30 text-[#ffa154] hover:text-orange-100'
            : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white',
        };
      case 'ek9-lever':
      case 's2000-pod':
      case 'rx7-rotary':
      default:
        return {
          bezel: 'bg-[#141210] border-amber-500/25',
          lcd: isPowered
            ? 'bg-[#181108] border-amber-500/40 text-amber-300'
            : 'bg-[#0c0a08] border-white/[0.06] text-amber-950/60',
          btnLegend: mainLightsOn
            ? 'text-amber-300 drop-shadow-[0_0_4px_rgba(245,158,11,0.55)]'
            : 'text-slate-300',
          btnActive: 'bg-amber-500/25 border-amber-400/70 text-amber-100',
          btnIdle: 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white',
        };
    }
  })();

  const isMechanicalHonda =
    climate.theme === 'ek9-lever' ||
    climate.theme === 's2000-pod' ||
    climate.theme === 'rx7-rotary';

  // Mobile Ultra-Compact Collapsible Climate Strip
  if (compactMobile && !mobileExpanded) {
    return (
      <div
        className={`w-full rounded-lg border ${themeStyles.bezel} px-1.5 py-0.5 flex items-center justify-between gap-1`}
      >
        <button
          type="button"
          {...instantPointerButton(() => setMobileExpanded(true))}
          className="touch-none flex items-center gap-1 min-w-0 flex-1 text-left cursor-pointer min-h-[26px]"
        >
          <div
            className={`px-1 py-0.5 rounded border font-mono-tabular text-[9.5px] font-bold whitespace-nowrap overflow-hidden ${themeStyles.lcd}`}
          >
            {isPowered ? (
              climate.theme === 'premio-green' ? (
                <span className="inline-flex items-center gap-1">
                  <span>{clockText} · {formatVentShort(state.acVentMode)} ·</span>
                  <span
                    key={`m-premio-${tempDialAnim.stepKey}-${state.acShowOutsideTemp ? 'o' : 't'}`}
                    className={`inline-block ${!state.acShowOutsideTemp && hvacOn ? tempDialAnim.animClass : ''}`}
                  >
                    {state.acShowOutsideTemp
                      ? `OUT ${ambientTempC}°`
                      : hvacOn
                      ? formatTempReadout(state.acSetTempC, true)
                      : 'OFF'}
                  </span>
                </span>
              ) : isMechanicalHonda || climate.theme === 'toyota-corolla-orange' ? (
                <span className="inline-flex items-center gap-1">
                  <span
                    key={`m-fan-${fanDialAnim.stepKey}`}
                    className={`inline-block ${fanDialAnim.animClass}`}
                  >
                    FAN {state.acFanSpeed}/{maxFan}
                  </span>
                  <span>·</span>
                  <span
                    key={`m-tmp-${tempDialAnim.stepKey}`}
                    className={`inline-block ${tempDialAnim.animClass}`}
                  >
                    {state.acSetTempC >= 31.8
                      ? 'HOT'
                      : state.acSetTempC <= 16.2
                      ? 'COLD'
                      : `${Math.round(state.acSetTempC)}°`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <span
                    key={`m-d-tmp-${tempDialAnim.stepKey}`}
                    className={`inline-block ${hvacOn ? tempDialAnim.animClass : ''}`}
                  >
                    {hvacOn ? formatTempReadout(state.acSetTempC, true) : 'OFF'}
                  </span>
                  <span>·</span>
                  <span
                    key={`m-d-fan-${fanDialAnim.stepKey}`}
                    className={`inline-block ${fanDialAnim.animClass}`}
                  >
                    F{state.acFanSpeed}
                  </span>
                </span>
              )
            ) : (
              'HVAC OFF'
            )}
          </div>
          <span
            className={`px-1 py-0.5 rounded border text-[9px] font-semibold truncate min-w-0 ${driverBadgeClass}`}
          >
            {state.driverNeedMsg}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            {...instantPointerButton(onToggleAc)}
            className={`touch-none min-h-[26px] px-1.5 rounded-md border text-[10px] font-bold cursor-pointer ${
              climate.hasEcoButton
                ? !state.acEnabled && hvacOn
                  ? themeStyles.btnActive
                  : themeStyles.btnIdle
                : state.acEnabled && isPowered
                ? themeStyles.btnActive
                : themeStyles.btnIdle
            }`}
          >
            {climate.hasEcoButton ? 'ECON' : 'A/C'}
          </button>
          {climate.hasAuto && (
            <button
              type="button"
              {...instantPointerButton(onToggleAuto)}
              className={`touch-none min-h-[26px] px-1.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                state.acAutoMode && isPowered ? themeStyles.btnActive : themeStyles.btnIdle
              }`}
            >
              AUTO
            </button>
          )}
          <button
            type="button"
            {...instantPointerButton(() => setMobileExpanded(true))}
            className="touch-none min-h-[26px] px-1.5 rounded-md border border-white/[0.1] tex-abs-switch text-[10px] font-semibold text-slate-200 cursor-pointer"
          >
            HVAC ▾
          </button>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // 2006 TOYOTA PREMIO AUTHENTIC WOODGRAIN + OLIVE-GREEN LCD FACEPLATE (1:1 PHOTO REPLICA)
  // ===========================================================================
  if (climate.theme === 'premio-green') {
    const btnTextClass = `transition-colors duration-200 ${themeStyles.btnLegend}`;
    const btnSurface =
      'bg-[#26292e] hover:bg-[#2f333a] active:bg-[#1e2126] border border-black/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]';

    return (
      <div className="w-full flex flex-col gap-1">
        {/* Driver Comfort & A/C Compressor Trips Status Hairline */}
        <div className="flex items-center justify-between gap-1 text-[9px] font-mono-tabular px-0.5 min-w-0">
          <span
            className={`px-1.5 py-[1px] rounded border text-[9px] font-semibold truncate min-w-0 ${driverBadgeClass}`}
            title={`Driver Comfort Score: ${state.driverComfortScore}%`}
          >
            {state.driverNeedMsg}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`px-1 py-[1px] rounded text-[9px] font-semibold ${hvacRightChip.cls}`}
              title={hvacRightChip.title}
            >
              {hvacRightChip.text}
            </span>
            {compactMobile && (
              <button
                type="button"
                {...instantPointerButton(() => setMobileExpanded(false))}
                className="touch-none px-1.5 py-[1px] rounded border border-white/15 text-[9px] text-slate-300 cursor-pointer"
              >
                ▴
              </button>
            )}
          </div>
        </div>

        {/* WALNUT WOODGRAIN SURROUND BEZEL */}
        <div className="w-full rounded-xl p-1 tex-walnut-trim border border-amber-900/60 shadow-inner">
          <div className="rounded-lg bg-[#16181c] border border-black/80 overflow-hidden flex flex-col gap-[2px] p-[2px]">
            {/* UPPER TIER: [FRONT/REAR] | [WIDE BLACK LENS WITH OLIVE-GREEN LCD + H/M/:00 + OUTSIDE TEMP] | [AUTO/OFF] */}
            <div className="grid grid-cols-12 gap-[2px]">
              {/* Left Wing: FRONT & REAR */}
              <div className="col-span-2 flex flex-col gap-[2px]">
                <button
                  type="button"
                  {...instantPointerButton(onSetFrontDefrost || onCycleVentMode)}
                  className={`touch-none flex-1 min-h-[30px] rounded-tl-md flex flex-col items-center justify-center px-0.5 cursor-pointer ${btnSurface} ${
                    state.acVentMode === 'DEFROST' && isPowered
                      ? 'ring-1 ring-amber-400/60'
                      : ''
                  }`}
                  title="Front Windshield Defrost + A/C Dehumidifier"
                >
                  <svg
                    viewBox="0 0 24 18"
                    className={`w-3.5 h-2.5 ${
                      state.acVentMode === 'DEFROST' && isPowered
                        ? 'text-amber-300'
                        : btnTextClass
                    }`}
                    aria-hidden="true"
                  >
                    <path
                      d="M4 13 L7 5 L17 5 L20 13 Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M9 15 Q8 12 9 10 M12 15 Q11 12 12 10 M15 15 Q14 12 15 10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span
                    className={`text-[7.5px] font-bold tracking-tight leading-none mt-0.5 ${
                      state.acVentMode === 'DEFROST' && isPowered
                        ? 'text-amber-300'
                        : btnTextClass
                    }`}
                  >
                    FRONT
                  </span>
                </button>

                <button
                  type="button"
                  {...instantPointerButton(() => onToggleRearDefrost?.())}
                  className={`touch-none flex-1 min-h-[30px] flex flex-col items-center justify-center px-0.5 cursor-pointer relative ${btnSurface}`}
                  title="Rear Window Defogger"
                >
                  {isPowered && state.rearDefrost && (
                    <span className="absolute top-1 left-1 w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.9)]" />
                  )}
                  <svg
                    viewBox="0 0 24 18"
                    className={`w-3.5 h-2.5 ${
                      state.rearDefrost && isPowered ? 'text-amber-300' : btnTextClass
                    }`}
                    aria-hidden="true"
                  >
                    <rect
                      x="4"
                      y="5"
                      width="16"
                      height="9"
                      rx="1"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M9 15 Q8 12 9 9 M12 15 Q11 12 12 9 M15 15 Q14 12 15 9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span
                    className={`text-[7.5px] font-bold tracking-tight leading-none mt-0.5 ${
                      state.rearDefrost && isPowered ? 'text-amber-300' : btnTextClass
                    }`}
                  >
                    REAR
                  </span>
                </button>
              </div>

              {/* Center Wide Gloss-Black Lens: Olive-Green LCD + H/M/:00 + OUTSIDE TEMP */}
              <div className="col-span-8 bg-[#0b0d10] border border-black rounded-[3px] px-1.5 pt-1 pb-0.5 flex flex-col justify-between">
                {/* Wide Olive-Green LCD Strip */}
                <div
                  className={`w-full rounded-[3px] border px-1.5 py-1 font-mono-tabular flex items-center justify-between gap-1 transition-all duration-200 ${themeStyles.lcd}`}
                >
                  {/* 1. Clock (1:38) */}
                  <span
                    className={`text-[12px] font-bold tracking-tight leading-none shrink-0 ${
                      isPowered ? 'opacity-95' : 'opacity-10'
                    }`}
                  >
                    {clockText}
                  </span>

                  {/* 2. Mini Fan + Rising Wedge Blower Bars */}
                  <div className={`flex items-end gap-[2px] shrink-0 transition-opacity duration-150 ${isPowered && hvacOn ? 'opacity-95' : 'opacity-15'}`}>
                    <Fan
                      className="w-2.5 h-2.5 self-start -mt-0.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ transform: `rotate(${state.acFanSpeed * 42}deg)` }}
                    />
                    <div className="flex items-end gap-[1px]">
                      {Array.from({ length: maxFan }, (_, i) => {
                        const lit = isPowered && i < state.acFanSpeed;
                        return (
                          <span
                            key={i}
                            style={{
                              height: `${3 + i * 1.4}px`,
                              transform: lit ? 'scaleY(1)' : 'scaleY(0.65)',
                              transformOrigin: 'bottom center',
                              transitionDelay: `${i * 14}ms`,
                            }}
                            className={`w-[2px] rounded-[0.5px] bg-current transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              lit ? 'opacity-95' : 'opacity-20'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Seated Person Air Direction Icon */}
                  <div className={`transition-opacity duration-150 ${isPowered && hvacOn ? 'opacity-95' : 'opacity-15'}`}>
                    <PremioAirflowIcon mode={state.acVentMode} />
                  </div>

                  {/* 4. TEMP 27.0 (or OUT 31) */}
                  <div className={`flex items-baseline gap-1 shrink-0 overflow-hidden ${isPowered ? 'opacity-95' : 'opacity-10'}`}>
                    <span className="text-[7px] font-bold uppercase tracking-tighter opacity-85">
                      {state.acShowOutsideTemp ? 'OUT' : 'TEMP'}
                    </span>
                    <span
                      key={`pr-tmp-${tempDialAnim.stepKey}-${state.acShowOutsideTemp ? 'o' : hvacOn ? 't' : 'off'}`}
                      className={`inline-block text-[12px] sm:text-[13px] font-bold leading-none tracking-tight ${
                        !state.acShowOutsideTemp && hvacOn ? tempDialAnim.animClass : ''
                      }`}
                    >
                      {state.acShowOutsideTemp
                        ? `${ambientTempC}°`
                        : hvacOn
                        ? formatTempReadout(state.acSetTempC)
                        : '--.-'}
                    </span>
                  </div>

                  {/* 5. Car Outline Recirc / Fresh Icon */}
                  <div className={`shrink-0 ${isPowered && hvacOn ? 'opacity-95' : 'opacity-15'}`}>
                    <PremioCarAirIcon recirculate={state.acRecirculate} className="w-5 h-3.5" />
                  </div>
                </div>

                {/* Black Trim Strip Under LCD: H / M / :00 on left, OUTSIDE TEMP on right */}
                <div className="flex items-center justify-between pt-1 pb-0.5 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      {...instantPointerButton(() => setClockOffsetMin((m) => m + 60))}
                      className="touch-none flex flex-col items-center cursor-pointer group"
                      title="Adjust Clock Hour (+1h)"
                    >
                      <span className={`text-[7px] font-bold leading-none ${btnTextClass}`}>H</span>
                      <span className="mt-[2px] w-3 h-[4px] rounded-[1px] bg-[#2a2d33] border border-white/15 group-hover:border-white/35" />
                    </button>
                    <button
                      type="button"
                      {...instantPointerButton(() => setClockOffsetMin((m) => m + 1))}
                      className="touch-none flex flex-col items-center cursor-pointer group"
                      title="Adjust Clock Minute (+1m)"
                    >
                      <span className={`text-[7px] font-bold leading-none ${btnTextClass}`}>M</span>
                      <span className="mt-[2px] w-3 h-[4px] rounded-[1px] bg-[#2a2d33] border border-white/15 group-hover:border-white/35" />
                    </button>
                    <button
                      type="button"
                      {...instantPointerButton(() =>
                        setClockOffsetMin((m) => m - new Date(clockNow.getTime() + m * 60000).getMinutes())
                      )}
                      className="touch-none flex flex-col items-center cursor-pointer group"
                      title="Reset Minutes to :00"
                    >
                      <span className={`text-[7px] font-bold leading-none ${btnTextClass}`}>:00</span>
                      <span className="mt-[2px] w-3 h-[4px] rounded-[1px] bg-[#2a2d33] border border-white/15 group-hover:border-white/35" />
                    </button>
                  </div>

                  <button
                    type="button"
                    {...instantPointerButton(onToggleOutsideTemp)}
                    className="touch-none flex items-center gap-1 cursor-pointer group"
                    title="Display Outside Ambient Temperature on Green LCD"
                  >
                    <span
                      className={`w-3.5 h-[5px] rounded-[1px] border ${
                        state.acShowOutsideTemp && isPowered
                          ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_5px_rgba(74,222,128,0.85)]'
                          : 'bg-[#2a2d33] border-white/20 group-hover:border-white/40'
                      }`}
                    />
                    <span className={`text-[6.5px] font-bold leading-[1.05] text-left ${btnTextClass}`}>
                      OUTSIDE
                      <br />
                      TEMP
                    </span>
                  </button>
                </div>
              </div>

              {/* Right Wing: AUTO & OFF */}
              <div className="col-span-2 flex flex-col gap-[2px]">
                <button
                  type="button"
                  {...instantPointerButton(onToggleAuto)}
                  className={`touch-none flex-1 min-h-[30px] rounded-tr-md flex items-center justify-center px-0.5 cursor-pointer ${btnSurface} ${
                    state.acAutoMode && isPowered ? 'ring-1 ring-emerald-400/60' : ''
                  }`}
                  title="AUTO Climate Control"
                >
                  <span className={`text-[8.5px] font-bold tracking-wide ${btnTextClass}`}>
                    AUTO
                  </span>
                </button>

                <button
                  type="button"
                  {...instantPointerButton(onTurnOff)}
                  className={`touch-none flex-1 min-h-[30px] flex items-center justify-center gap-0.5 px-0.5 cursor-pointer ${btnSurface}`}
                  title="Turn Climate Control OFF"
                >
                  <Fan className={`w-2.5 h-2.5 shrink-0 ${btnTextClass}`} />
                  <span className={`text-[8.5px] font-bold ${btnTextClass}`}>OFF</span>
                </button>
              </div>
            </div>

            {/* BOTTOM ROW: [A/C] | [v FAN ^] | [MODE] | [v TEMP ^] | [RECIRC / FRESH] */}
            <div className="grid grid-cols-12 gap-[2px] text-[8.5px] font-bold">
              {/* 1. A/C with left green LED indicator bar */}
              <button
                type="button"
                {...instantPointerButton(onToggleAc)}
                className={`touch-none col-span-2 min-h-[26px] rounded-bl-md flex items-center justify-center gap-1 px-1 cursor-pointer ${btnSurface}`}
                title="Toggle A/C Compressor"
              >
                <span
                  className={`w-2 h-[3px] rounded-full shrink-0 ${
                    state.acEnabled && hvacOn
                      ? 'bg-emerald-400 shadow-[0_0_6px_rgba(74,222,128,0.95)]'
                      : 'bg-black/70 border border-white/15'
                  }`}
                />
                <span className={btnTextClass}>A/C</span>
              </button>

              {/* 2. v [fan] ^ Rocker */}
              <div className={`col-span-3 min-h-[26px] grid grid-cols-3 items-center ${btnSurface}`}>
                <button
                  type="button"
                  {...instantPointerButton(() => onStepFan(-1))}
                  className={`touch-none h-full flex items-center justify-center cursor-pointer hover:bg-white/5 active:scale-90 transition-transform duration-100 ${btnTextClass}`}
                  title="Fan Speed Down"
                >
                  ∨
                </button>
                <span className={`flex items-center justify-center pointer-events-none ${btnTextClass}`}>
                  <Fan
                    className="w-3 h-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `rotate(${state.acFanSpeed * 42}deg)` }}
                  />
                </span>
                <button
                  type="button"
                  {...instantPointerButton(() => onStepFan(1))}
                  className={`touch-none h-full flex items-center justify-center cursor-pointer hover:bg-white/5 active:scale-90 transition-transform duration-100 ${btnTextClass}`}
                  title="Fan Speed Up"
                >
                  ∧
                </button>
              </div>

              {/* 3. MODE */}
              <button
                type="button"
                {...instantPointerButton(onCycleVentMode)}
                className={`touch-none col-span-2 min-h-[26px] flex items-center justify-center cursor-pointer active:scale-95 transition-transform duration-100 ${btnSurface}`}
                title="Cycle Vent Airflow Direction"
              >
                <span className={`text-[8px] ${btnTextClass}`}>MODE</span>
              </button>

              {/* 4. v TEMP ^ Rocker */}
              <div className={`col-span-3 min-h-[26px] grid grid-cols-3 items-center ${btnSurface}`}>
                <button
                  type="button"
                  {...instantPointerButton(() => onStepTemp(-0.5))}
                  className={`touch-none h-full flex items-center justify-center cursor-pointer hover:bg-white/5 active:scale-90 transition-transform duration-100 ${btnTextClass}`}
                  title="Temperature Down"
                >
                  ∨
                </button>
                <span
                  key={`pr-rck-${tempDialAnim.stepKey}`}
                  className={`text-[7.5px] text-center pointer-events-none ${btnTextClass} ${
                    tempDialAnim.stepKey > 0 ? 'animate-hvac-pop' : ''
                  }`}
                >
                  TEMP
                </span>
                <button
                  type="button"
                  {...instantPointerButton(() => onStepTemp(0.5))}
                  className={`touch-none h-full flex items-center justify-center cursor-pointer hover:bg-white/5 active:scale-90 transition-transform duration-100 ${btnTextClass}`}
                  title="Temperature Up"
                >
                  ∧
                </button>
              </div>

              {/* 5. Recirculate / Fresh Rocker */}
              <div className={`col-span-2 min-h-[26px] rounded-br-md grid grid-cols-2 items-center ${btnSurface}`}>
                <button
                  type="button"
                  {...instantPointerButton(() => (onSetRecircExact ? onSetRecircExact(true) : onToggleRecirc()))}
                  className={`touch-none h-full flex items-center justify-center cursor-pointer hover:bg-white/5 ${
                    state.acRecirculate && hvacOn ? 'text-emerald-300' : btnTextClass
                  }`}
                  title="Recirculate Cabin Air"
                >
                  <PremioCarAirIcon recirculate className="w-4 h-3" />
                </button>
                <button
                  type="button"
                  {...instantPointerButton(() => (onSetRecircExact ? onSetRecircExact(false) : onToggleRecirc()))}
                  className={`touch-none h-full flex items-center justify-center cursor-pointer border-l border-black/50 hover:bg-white/5 ${
                    !state.acRecirculate && hvacOn ? 'text-emerald-300' : btnTextClass
                  }`}
                  title="Fresh Outside Air"
                >
                  <PremioCarAirIcon recirculate={false} className="w-4 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // 2012 TOYOTA COROLLA 1.3 XLi (E140) 3-DIAL METALLIC SILVER UNIT (PHOTO REPLICA)
  // ===========================================================================
  if (climate.theme === 'toyota-corolla-orange') {
    // Rotary dial angles match physical photo arcs
    const ventAngleMap: Record<HvacVentMode, number> = {
      FACE: 0,
      BI_LEVEL: -48,
      FOOT: -102,
      DEFROST: 96,
    };
    const ventAngleDeg = ventAngleMap[state.acVentMode] ?? 0;
    const fanAngles = [-80, -40, 0, 40, 80];
    const fanStep = Math.max(0, Math.min(4, Math.round(state.acFanSpeed)));
    const fanAngleDeg = fanAngles[fanStep] ?? -80;
    const tempAngleDeg = -108 + tempNorm * 216;

    const corollaInk = mainLightsOn ? '#ff8b2b' : '#f1f5f9';
    const corollaGlowClass = mainLightsOn
      ? 'drop-shadow-[0_0_5px_rgba(255,123,24,0.85)]'
      : '';
    const corollaKnobRim =
      'bg-gradient-to-b from-[#eef1f5] via-[#adb4be] to-[#6d747e] shadow-[0_6px_14px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.85)]';
    const corollaWell =
      'bg-gradient-to-b from-[#5e656f] via-[#838a94] to-[#b5bcc6] shadow-[inset_0_3px_7px_rgba(0,0,0,0.68),0_1px_0_rgba(255,255,255,0.45)]';
    const selectVent = (mode: HvacVentMode) => {
      if (onSetVentMode) onSetVentMode(mode);
      else if (mode === 'DEFROST' && onSetFrontDefrost) onSetFrontDefrost();
      else onCycleVentMode();
    };

    return (
      <div className="w-full flex flex-col gap-1.5 select-none">
        {/* Driver Comfort & A/C Compressor Telemetry Hairline */}
        <div className="flex items-center justify-between gap-1 text-[9px] font-mono-tabular px-0.5 min-w-0">
          <span
            className={`px-1.5 py-[1px] rounded border text-[9px] font-semibold truncate min-w-0 ${driverBadgeClass}`}
            title={`Driver Comfort Score: ${state.driverComfortScore}%`}
          >
            {state.driverNeedMsg}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`px-1 py-[1px] rounded text-[9px] font-semibold ${hvacRightChip.cls}`}
              title={hvacRightChip.title}
            >
              {hvacRightChip.text}
            </span>
            {compactMobile && (
              <button
                type="button"
                {...instantPointerButton(() => setMobileExpanded(false))}
                className="touch-none px-1.5 py-[1px] rounded border border-white/15 text-[9px] text-slate-300 cursor-pointer"
              >
                ▴
              </button>
            )}
          </div>
        </div>

        {/* BRUSHED METALLIC SILVER E140 FASCIA */}
        <div
          className="relative w-full rounded-2xl border border-[#565c66] overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.65)]"
          style={{
            background:
              'linear-gradient(172deg, #d7dce2 0%, #b5bcc5 36%, #99a0aa 72%, #868d97 100%)',
          }}
        >
          {/* Subtle upper trim bezel line */}
          <div className="h-[3px] w-full bg-gradient-to-r from-[#2c3037] via-[#4a505a] to-[#2c3037] border-b border-white/40" />

          {/* 3-DIAL HORIZONTAL ROW */}
          <div className="px-2 py-2.5 grid grid-cols-3 items-center gap-1.5">
            {/* ------------------------------------------------------------- */}
            {/* LEFT DIAL: VENTILATION MODE + CENTER RECIRCULATION PUSHBUTTON */}
            {/* ------------------------------------------------------------- */}
            <div className="flex flex-col items-center">
              <div className={`relative w-[96px] h-[96px] rounded-full p-[5px] flex items-center justify-center ${corollaWell}`}>
                {/* Silver knurled outer ring */}
                <div
                  className={`relative w-full h-full rounded-full p-[5px] flex items-center justify-center ${corollaKnobRim}`}
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 3deg, rgba(30,34,40,0.28) 3deg 6deg), linear-gradient(160deg, #eef1f5 0%, #aeb5bf 48%, #6d747e 100%)',
                  }}
                >
                  {/* Rotating pointer notch */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      transform: `rotate(${ventAngleDeg}deg)`,
                      transition: 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <span
                      className="block w-[4px] h-[7px] rounded-b-sm mx-auto mt-[1px]"
                      style={{
                        backgroundColor: mainLightsOn ? '#ff8b2b' : '#f8fafc',
                        boxShadow: mainLightsOn
                          ? '0 0 6px rgba(255,123,24,0.95)'
                          : '0 0 3px rgba(0,0,0,0.65)',
                      }}
                    />
                  </div>

                  {/* Black dial face */}
                  <div className="relative w-full h-full rounded-full bg-gradient-to-b from-[#23262c] via-[#191b20] to-[#121418] border border-black/80 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] flex items-center justify-center">
                    {/* FACE (Top 12 o'clock) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => selectVent('FACE'))}
                      title="Face Vents"
                      aria-label="Face Vents"
                      className={`touch-none absolute top-[3px] left-1/2 -translate-x-1/2 w-6 h-5 flex items-center justify-center cursor-pointer transition-opacity ${
                        state.acVentMode === 'FACE' ? 'opacity-100' : 'opacity-65 hover:opacity-100'
                      } ${corollaGlowClass}`}
                      style={{ color: state.acVentMode === 'FACE' ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk }}
                    >
                      <PremioAirflowIcon mode="FACE" />
                    </button>

                    {/* BI-LEVEL (Upper-Left ~10 o'clock) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => selectVent('BI_LEVEL'))}
                      title="Bi-Level (Face + Foot)"
                      aria-label="Bi-Level Vents"
                      className={`touch-none absolute top-[15px] left-[4px] w-6 h-5 flex items-center justify-center cursor-pointer transition-opacity ${
                        state.acVentMode === 'BI_LEVEL' ? 'opacity-100' : 'opacity-65 hover:opacity-100'
                      } ${corollaGlowClass}`}
                      style={{ color: state.acVentMode === 'BI_LEVEL' ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk }}
                    >
                      <PremioAirflowIcon mode="BI_LEVEL" />
                    </button>

                    {/* FOOT (Lower-Left ~7:30) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => selectVent('FOOT'))}
                      title="Footwell Vents"
                      aria-label="Footwell Vents"
                      className={`touch-none absolute bottom-[12px] left-[6px] w-6 h-5 flex items-center justify-center cursor-pointer transition-opacity ${
                        state.acVentMode === 'FOOT' ? 'opacity-100' : 'opacity-65 hover:opacity-100'
                      } ${corollaGlowClass}`}
                      style={{ color: state.acVentMode === 'FOOT' ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk }}
                    >
                      <PremioAirflowIcon mode="FOOT" />
                    </button>

                    {/* FRONT DEFROST (Upper/Lower-Right) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => selectVent('DEFROST'))}
                      title="Windshield Defrost + A/C"
                      aria-label="Windshield Defrost"
                      className={`touch-none absolute bottom-[12px] right-[5px] w-6 h-5 flex items-center justify-center cursor-pointer transition-opacity ${
                        state.acVentMode === 'DEFROST' ? 'opacity-100' : 'opacity-65 hover:opacity-100'
                      } ${corollaGlowClass}`}
                      style={{ color: state.acVentMode === 'DEFROST' ? '#fb923c' : corollaInk }}
                    >
                      <svg viewBox="0 0 22 16" className="w-4 h-3" aria-hidden="true">
                        <path
                          d="M3 11 L6 4 L16 4 L19 11 Z"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M8.5 13.5 Q7.5 11 8.5 8.8 M11 13.5 Q10 11 11 8.8 M13.5 13.5 Q12.5 11 13.5 8.8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>

                    {/* Subtle Foot/Defrost upper-right glyph matching photo symmetry */}
                    <button
                      type="button"
                      {...instantPointerButton(() => selectVent('DEFROST'))}
                      title="Foot + Windshield Defrost"
                      aria-label="Foot and Defrost"
                      className={`touch-none absolute top-[15px] right-[4px] w-6 h-5 flex items-center justify-center cursor-pointer transition-opacity ${
                        state.acVentMode === 'DEFROST' ? 'opacity-100' : 'opacity-65 hover:opacity-100'
                      } ${corollaGlowClass}`}
                      style={{ color: state.acVentMode === 'DEFROST' ? '#fb923c' : corollaInk }}
                    >
                      <PremioAirflowIcon mode="DEFROST" />
                    </button>

                    {/* CENTER PUSH-BUTTON: RECIRCULATION */}
                    <button
                      type="button"
                      {...instantPointerButton(onToggleRecirc)}
                      title={state.acRecirculate ? 'Recirculated Cabin Air ON' : 'Fresh Outside Intake ON'}
                      aria-label="Toggle Air Recirculation"
                      className={`touch-none relative w-[34px] h-[34px] rounded-full border border-black/85 bg-gradient-to-b from-[#2b2f37] to-[#17191f] shadow-[0_2px_5px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform ${corollaGlowClass}`}
                      style={{ color: corollaInk }}
                    >
                      <PremioCarAirIcon recirculate={state.acRecirculate} className="w-[22px] h-[13px]" />
                      <span
                        className={`mt-[1px] w-2.5 h-[2.5px] rounded-full transition-all ${
                          state.acRecirculate && isPowered
                            ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.95)]'
                            : 'bg-black/60'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* CENTER DIAL: FAN SPEED (0–4) + CENTER REAR DEFOGGER BUTTON    */}
            {/* ------------------------------------------------------------- */}
            <div className="flex flex-col items-center translate-y-[2px]">
              <div className={`relative w-[84px] h-[84px] rounded-full p-[4.5px] flex items-center justify-center ${corollaWell}`}>
                <div
                  className={`relative w-full h-full rounded-full p-[4.5px] flex items-center justify-center ${corollaKnobRim}`}
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 3deg, rgba(30,34,40,0.28) 3deg 6deg), linear-gradient(160deg, #eef1f5 0%, #aeb5bf 48%, #6d747e 100%)',
                  }}
                >
                  {/* Rotating pointer notch */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      transform: `rotate(${fanAngleDeg}deg)`,
                      transition: 'transform 170ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <span
                      className="block w-[3.5px] h-[6.5px] rounded-b-sm mx-auto mt-[1px]"
                      style={{
                        backgroundColor: mainLightsOn ? '#ff8b2b' : '#f8fafc',
                        boxShadow: mainLightsOn
                          ? '0 0 6px rgba(255,123,24,0.95)'
                          : '0 0 3px rgba(0,0,0,0.65)',
                      }}
                    />
                  </div>

                  {/* Black dial face with 0, 1, 2, 3, 4 arc */}
                  <div className="relative w-full h-full rounded-full bg-gradient-to-b from-[#23262c] via-[#191b20] to-[#121418] border border-black/80 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] flex items-center justify-center font-mono-tabular">
                    {/* Fan OFF / 0 */}
                    <button
                      type="button"
                      {...instantPointerButton(() => (onSetFanExact ? onSetFanExact(0) : onTurnOff()))}
                      title="Blower OFF (0)"
                      aria-label="Fan Speed 0 Off"
                      className={`touch-none absolute left-[4px] bottom-[21px] w-4 h-4 flex items-center justify-center text-[9px] font-bold cursor-pointer ${corollaGlowClass}`}
                      style={{ color: fanStep === 0 ? '#ffffff' : corollaInk, opacity: fanStep === 0 ? 1 : 0.72 }}
                    >
                      0
                    </button>
                    {/* Fan 1 */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onSetFanExact?.(1))}
                      title="Blower Speed 1"
                      aria-label="Fan Speed 1"
                      className={`touch-none absolute left-[10px] top-[12px] w-4 h-4 flex items-center justify-center text-[10px] font-bold cursor-pointer ${corollaGlowClass}`}
                      style={{ color: fanStep === 1 ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk, opacity: fanStep === 1 ? 1 : 0.72 }}
                    >
                      1
                    </button>
                    {/* Fan 2 (Top) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onSetFanExact?.(2))}
                      title="Blower Speed 2"
                      aria-label="Fan Speed 2"
                      className={`touch-none absolute top-[2px] left-1/2 -translate-x-1/2 w-4 h-4 flex items-center justify-center text-[10.5px] font-bold cursor-pointer ${corollaGlowClass}`}
                      style={{ color: fanStep === 2 ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk, opacity: fanStep === 2 ? 1 : 0.72 }}
                    >
                      2
                    </button>
                    {/* Fan 3 */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onSetFanExact?.(3))}
                      title="Blower Speed 3"
                      aria-label="Fan Speed 3"
                      className={`touch-none absolute right-[10px] top-[12px] w-4 h-4 flex items-center justify-center text-[10px] font-bold cursor-pointer ${corollaGlowClass}`}
                      style={{ color: fanStep === 3 ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk, opacity: fanStep === 3 ? 1 : 0.72 }}
                    >
                      3
                    </button>
                    {/* Fan 4 */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onSetFanExact?.(4))}
                      title="Blower Speed 4 (MAX)"
                      aria-label="Fan Speed 4"
                      className={`touch-none absolute right-[4px] bottom-[21px] w-4 h-4 flex items-center justify-center text-[10px] font-bold cursor-pointer ${corollaGlowClass}`}
                      style={{ color: fanStep === 4 ? (mainLightsOn ? '#ff9b3d' : '#ffffff') : corollaInk, opacity: fanStep === 4 ? 1 : 0.72 }}
                    >
                      4
                    </button>

                    {/* Subtle fan icon below 0 matching photo */}
                    <Fan
                      className={`w-2.5 h-2.5 absolute bottom-[8px] left-[13px] opacity-75 pointer-events-none ${corollaGlowClass}`}
                      style={{ color: corollaInk }}
                    />

                    {/* CENTER PUSH-BUTTON: REAR WINDOW DEFOGGER */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onToggleRearDefrost?.())}
                      title="Rear Window Defogger"
                      aria-label="Toggle Rear Window Defogger"
                      className={`touch-none relative w-[31px] h-[31px] rounded-full border border-black/85 bg-gradient-to-b from-[#2b2f37] to-[#17191f] shadow-[0_2px_5px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform ${corollaGlowClass}`}
                      style={{ color: state.rearDefrost && isPowered ? '#fb923c' : corollaInk }}
                    >
                      <svg viewBox="0 0 22 16" className="w-[15px] h-[11px]" aria-hidden="true">
                        <rect
                          x="2.5"
                          y="3"
                          width="17"
                          height="10"
                          rx="1.2"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                        />
                        <path
                          d="M7 14 Q6.2 8 7 2 M11 14 Q10.2 8 11 2 M15 14 Q14.2 8 15 2"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.25"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span
                        className={`mt-[1px] w-2.5 h-[2.5px] rounded-full transition-all ${
                          state.rearDefrost && isPowered
                            ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.95)]'
                            : 'bg-black/60'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* RIGHT DIAL: TEMPERATURE BLUE-TO-RED ARC + CENTER A/C BUTTON   */}
            {/* ------------------------------------------------------------- */}
            <div className="flex flex-col items-center">
              <div className={`relative w-[96px] h-[96px] rounded-full p-[5px] flex items-center justify-center ${corollaWell}`}>
                <div
                  className={`relative w-full h-full rounded-full p-[5px] flex items-center justify-center ${corollaKnobRim}`}
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 3deg, rgba(30,34,40,0.28) 3deg 6deg), linear-gradient(160deg, #eef1f5 0%, #aeb5bf 48%, #6d747e 100%)',
                  }}
                >
                  {/* Rotating pointer notch */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      transform: `rotate(${tempAngleDeg}deg)`,
                      transition: 'transform 170ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <span
                      className="block w-[4px] h-[7px] rounded-b-sm mx-auto mt-[1px]"
                      style={{
                        backgroundColor: mainLightsOn ? '#ff8b2b' : '#f8fafc',
                        boxShadow: mainLightsOn
                          ? '0 0 6px rgba(255,123,24,0.95)'
                          : '0 0 3px rgba(0,0,0,0.65)',
                      }}
                    />
                  </div>

                  {/* Black dial face with SVG Blue->WhiteTicks->Red arc */}
                  <div className="relative w-full h-full rounded-full bg-gradient-to-b from-[#23262c] via-[#191b20] to-[#121418] border border-black/80 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] flex items-center justify-center">
                    <svg viewBox="0 0 80 80" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                      {/* Blue Cold Arc (left) */}
                      <path
                        d="M 15.8 55 A 28 28 0 0 1 25 16.5"
                        fill="none"
                        stroke="#2ea3f2"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                      {/* Neutral top ticks */}
                      {[-24, -12, 0, 12, 24].map((deg) => (
                        <line
                          key={deg}
                          x1="40"
                          y1="9"
                          x2="40"
                          y2="13.5"
                          stroke={corollaInk}
                          strokeWidth="1.8"
                          transform={`rotate(${deg} 40 40)`}
                        />
                      ))}
                      {/* Red Hot Arc (right) */}
                      <path
                        d="M 55 16.5 A 28 28 0 0 1 64.2 55"
                        fill="none"
                        stroke="#ef3d2d"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                    </svg>

                    {/* Left half tap -> Cooler (-2°C) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onStepTemp(-2))}
                      title="Turn Temperature Cooler"
                      aria-label="Turn Temperature Cooler"
                      className="touch-none absolute left-0 top-0 bottom-0 w-1/2 rounded-l-full cursor-pointer"
                    />
                    {/* Right half tap -> Warmer (+2°C) */}
                    <button
                      type="button"
                      {...instantPointerButton(() => onStepTemp(2))}
                      title="Turn Temperature Warmer"
                      aria-label="Turn Temperature Warmer"
                      className="touch-none absolute right-0 top-0 bottom-0 w-1/2 rounded-r-full cursor-pointer"
                    />

                    {/* CENTER PUSH-BUTTON: A/C */}
                    <button
                      type="button"
                      {...instantPointerButton(onToggleAc)}
                      title="Toggle A/C Compressor"
                      aria-label="Toggle A/C"
                      className={`touch-none relative z-10 w-[34px] h-[34px] rounded-full border border-black/85 bg-gradient-to-b from-[#2b2f37] to-[#17191f] shadow-[0_2px_5px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform ${corollaGlowClass}`}
                    >
                      <span
                        className="text-[9.5px] font-bold tracking-tight leading-none"
                        style={{ color: state.acEnabled && isPowered ? '#34d399' : corollaInk }}
                      >
                        A/C
                      </span>
                      <span
                        className={`mt-[2px] w-2.5 h-[2.5px] rounded-full transition-all ${
                          state.acEnabled && isPowered
                            ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)]'
                            : 'bg-black/60'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Lower contoured brushed-silver trim seam + fine temperature slider / status */}
          <div className="border-t border-[#4b515a]/80 bg-gradient-to-b from-[#cbd1d8] to-[#aeb5bf] px-3 py-1.5 flex items-center justify-between gap-2 text-[9.5px] font-mono-tabular text-[#1e232b]">
            <span className="font-bold">COLD</span>
            <input
              type="range"
              min={16}
              max={32}
              step={1}
              value={Math.round(state.acSetTempC)}
              {...pointerRangeProps(16, 32, 1, (val) => onSetTempExact?.(val))}
              onChange={(e) => onSetTempExact?.(Number(e.target.value))}
              aria-label="Corolla Temperature Blend Dial"
              className="touch-none flex-1 h-1.5 rounded-lg appearance-none cursor-pointer bg-gradient-to-r from-[#2ea3f2] via-[#7c838d] to-[#ef3d2d] accent-[#23262c]"
            />
            <span className="font-bold">HOT</span>
            <span className="font-bold px-1.5 py-0.5 rounded bg-[#1d2128] text-[9px] text-[#ff9338] border border-black/60 min-w-[40px] text-center">
              {formatTempReadout(state.acSetTempC, true)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // ALL OTHER BRAND-SPECIFIC CLIMATE UNITS (Civic EK9, VW Climatronic, Ford SYNC, AMG, BMW IHKA, etc.)
  // ===========================================================================
  return (
    <div
      className={`w-full rounded-xl border ${themeStyles.bezel} p-1.5 flex flex-col gap-1 relative overflow-hidden`}
    >
      {/* Header label + Driver Comfort pill + Mobile collapse */}
      <div className="flex items-center justify-between gap-1 text-[9px] font-mono-tabular min-w-0">
        <div className="flex items-center gap-1 min-w-0">
          <span className="font-semibold text-slate-300 uppercase tracking-wide shrink-0 max-w-[78px] truncate">
            {climate.unitLabel}
          </span>
          <span
            className={`px-1.5 py-[1px] rounded border text-[9px] font-semibold truncate min-w-0 ${driverBadgeClass}`}
            title={`Driver Comfort Score: ${state.driverComfortScore}%`}
          >
            {state.driverNeedMsg}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`px-1 py-[1px] rounded text-[9px] font-semibold ${hvacRightChip.cls}`}
            title={hvacRightChip.title}
          >
            {hvacRightChip.text}
          </span>
          {compactMobile && (
            <button
              type="button"
              {...instantPointerButton(() => setMobileExpanded(false))}
              className="touch-none px-1.5 py-[1px] rounded border border-white/15 text-[9px] text-slate-300 cursor-pointer"
            >
              ▴
            </button>
          )}
        </div>
      </div>

      {isMechanicalHonda ? (
        /* 90s JDM MECHANICAL LEVER / POD (EK9 Civic Type R, S2000 AP1, RX-7 FD3S) */
        <div className={`rounded-lg border px-2 py-1.5 font-mono-tabular ${themeStyles.lcd}`}>
          <div className="flex items-center justify-between gap-2 text-[9px] pb-1">
            <span className="text-sky-400 font-bold">COLD</span>
            <span className="flex items-center gap-1.5 opacity-90">
              {climate.theme !== 'ek9-lever' && (
                <MiniRotaryKnob
                  fraction={tempNorm}
                  size={14}
                  accentColor="#fbbf24"
                />
              )}
              <span>
                {climate.theme === 'ek9-lever' ? 'SLIDE TEMP LEVER' : 'TEMP DIAL'}
              </span>
              <span
                key={`mech-tmp-${tempDialAnim.stepKey}`}
                className={`inline-block font-bold px-1 rounded bg-black/30 border border-current/20 ${tempDialAnim.animClass}`}
              >
                {formatTempReadout(state.acSetTempC, true)}
              </span>
              <span>· {formatVentShort(state.acVentMode)}</span>
            </span>
            <span className="text-red-400 font-bold">HOT</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={16}
              max={32}
              step={1}
              value={Math.round(state.acSetTempC)}
              {...pointerRangeProps(16, 32, 1, (val) => onSetTempExact?.(val))}
              onChange={(e) => onSetTempExact?.(Number(e.target.value))}
              aria-label="Mechanical temperature lever"
              className="touch-none flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-gradient-to-r from-sky-500 via-slate-400 to-red-500 accent-amber-300"
            />
            <div className="flex items-center gap-1">
              {climate.theme !== 'ek9-lever' && (
                <MiniRotaryKnob
                  fraction={fanNorm}
                  size={15}
                  accentColor="#fbbf24"
                  dimmed={!isPowered}
                />
              )}
              <div className="flex items-center gap-0.5">
                {[0, 1, 2, 3, 4].map((step) => (
                  <button
                    key={step}
                    type="button"
                    {...instantPointerButton(() => onSetFanExact?.(step))}
                    className={`touch-none min-w-[18px] h-[20px] rounded text-[9px] font-bold border cursor-pointer transition-all duration-150 active:scale-90 ${
                      state.acFanSpeed === step && (step === 0 || isPowered)
                        ? 'bg-amber-500/35 border-amber-300 text-amber-100 scale-[1.03]'
                        : 'border-white/15 bg-black/40 text-slate-400'
                    }`}
                  >
                    {step === 0 ? '0' : step}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* DIGITAL DUAL-ZONE / AUTO CLIMATE HEAD UNITS (VW Climatronic, Ford SYNC, AMG Thermatic, BMW IHKA, GT-R, Supra, STI) */
        <div
          className={`rounded-lg border px-2 py-1.5 font-mono-tabular transition-colors ${themeStyles.lcd}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <MiniRotaryKnob
                fraction={tempNorm}
                size={18}
                dimmed={!isPowered || !hvacOn}
              />
              <div className="flex flex-col overflow-hidden">
                <span className="text-[8px] opacity-75">
                  {climate.isDualZone ? 'L-ZONE' : 'SET'}
                </span>
                <span
                  key={`dz-l-${tempDialAnim.stepKey}-${state.acShowOutsideTemp ? 'o' : hvacOn ? 't' : 'off'}`}
                  className={`inline-block text-sm font-bold leading-tight ${
                    isPowered && !state.acShowOutsideTemp && hvacOn ? tempDialAnim.animClass : ''
                  }`}
                >
                  {isPowered
                    ? state.acShowOutsideTemp
                      ? `OUT ${ambientTempC}°`
                      : hvacOn
                      ? formatTempReadout(state.acSetTempC, true)
                      : 'OFF'
                    : '--.-°'}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center gap-0.5">
              <div className="flex items-center gap-1 text-[8px]">
                {climate.hasAuto && (
                  <span
                    className={
                      isPowered && state.acAutoMode ? 'font-bold underline' : 'opacity-35'
                    }
                  >
                    AUTO
                  </span>
                )}
                <span
                  className={
                    isPowered && state.acEnabled && hvacOn ? 'font-bold' : 'opacity-35'
                  }
                >
                  {climate.hasEcoButton && !state.acEnabled ? 'ECON' : 'A/C'}
                </span>
                <span className={isPowered ? 'opacity-85' : 'opacity-25'}>
                  {formatVentShort(state.acVentMode)}
                </span>
              </div>
              <div className="flex items-end gap-1">
                <Fan
                  className={`w-2.5 h-2.5 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isPowered && hvacOn ? 'opacity-90' : 'opacity-20'
                  }`}
                  style={{ transform: `rotate(${state.acFanSpeed * 42}deg)` }}
                />
                <div className="flex items-end gap-[2px]">
                  {Array.from({ length: maxFan }, (_, i) => {
                    const lit = isPowered && i < state.acFanSpeed;
                    return (
                      <span
                        key={i}
                        style={{
                          height: `${5 + i * 1.4}px`,
                          transform: lit ? 'scaleY(1)' : 'scaleY(0.65)',
                          transformOrigin: 'bottom center',
                          transitionDelay: `${i * 15}ms`,
                        }}
                        className={`w-[3px] rounded-[1px] bg-current transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          lit ? 'opacity-95' : 'opacity-20'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex flex-col items-end overflow-hidden">
                <span className="text-[8px] opacity-75">
                  {climate.isDualZone ? 'R-ZONE' : 'OUTSIDE'}
                </span>
                <span
                  key={`dz-r-${rightTempDialAnim.stepKey}-${hvacOn ? 't' : 'off'}`}
                  className={`inline-block text-sm font-bold leading-tight ${
                    isPowered && climate.isDualZone && hvacOn ? rightTempDialAnim.animClass : ''
                  }`}
                >
                  {isPowered
                    ? climate.isDualZone
                      ? hvacOn
                        ? formatTempReadout(state.acDualZoneRightC, true)
                        : 'OFF'
                      : `${ambientTempC}°C`
                    : '--.-°'}
                </span>
              </div>
              {climate.isDualZone && (
                <MiniRotaryKnob
                  fraction={rightTempNorm}
                  size={18}
                  dimmed={!isPowered || !hvacOn}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* TACTILE CLIMATE CONTROL BUTTON DECK */}
      <div className={`grid grid-cols-12 gap-1 text-[9px] font-semibold ${themeStyles.btnLegend}`}>
        {!isMechanicalHonda ? (
          <div className="col-span-4 grid grid-cols-2 gap-0.5">
            <button
              type="button"
              {...instantPointerButton(() => onStepTemp(-1))}
              className={`touch-none min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform duration-100 ${themeStyles.btnIdle}`}
              title="Cooler temperature"
            >
              <Thermometer className="w-2.5 h-2.5 text-sky-400" />
              <span>−</span>
            </button>
            <button
              type="button"
              {...instantPointerButton(() => onStepTemp(1))}
              className={`touch-none min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform duration-100 ${themeStyles.btnIdle}`}
              title="Warmer temperature"
            >
              <Flame className="w-2.5 h-2.5 text-orange-400" />
              <span>+</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            {...instantPointerButton(onCycleVentMode)}
            className={`touch-none col-span-4 min-h-[24px] rounded border flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-transform duration-100 ${themeStyles.btnIdle}`}
          >
            <Wind className="w-2.5 h-2.5" />
            <span>{formatVentShort(state.acVentMode)}</span>
          </button>
        )}

        {!isMechanicalHonda ? (
          <div className="col-span-4 grid grid-cols-2 gap-0.5">
            <button
              type="button"
              {...instantPointerButton(() => onStepFan(-1))}
              className={`touch-none min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform duration-100 ${themeStyles.btnIdle}`}
              title="Decrease blower fan speed"
            >
              <Fan
                className="w-2.5 h-2.5 transition-transform duration-200"
                style={{ transform: `rotate(${state.acFanSpeed * 35}deg)` }}
              />
              <span>−</span>
            </button>
            <button
              type="button"
              {...instantPointerButton(() => onStepFan(1))}
              className={`touch-none min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform duration-100 ${themeStyles.btnIdle}`}
              title="Increase blower fan speed"
            >
              <Fan
                className="w-2.5 h-2.5 transition-transform duration-200"
                style={{ transform: `rotate(${state.acFanSpeed * 35}deg)` }}
              />
              <span>+</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            {...instantPointerButton(onToggleRecirc)}
            className={`touch-none col-span-4 min-h-[24px] rounded border flex items-center justify-center gap-1 cursor-pointer ${
              state.acRecirculate && isPowered ? themeStyles.btnActive : themeStyles.btnIdle
            }`}
          >
            <RefreshCw className="w-2.5 h-2.5" />
            <span>{state.acRecirculate ? 'RECIRC' : 'FRESH'}</span>
          </button>
        )}

        <button
          type="button"
          {...instantPointerButton(onToggleAc)}
          className={`touch-none col-span-2 min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer ${
            climate.hasEcoButton
              ? !state.acEnabled && hvacOn
                ? themeStyles.btnActive
                : themeStyles.btnIdle
              : state.acEnabled && isPowered
              ? themeStyles.btnActive
              : themeStyles.btnIdle
          }`}
          title={climate.hasEcoButton ? 'VW ECON turns compressor OFF' : 'Toggle A/C Compressor'}
        >
          <Snowflake className="w-2.5 h-2.5 shrink-0" />
          <span>{climate.hasEcoButton ? 'ECON' : 'A/C'}</span>
        </button>

        {climate.hasAuto ? (
          <button
            type="button"
            {...instantPointerButton(onToggleAuto)}
            className={`touch-none col-span-2 min-h-[24px] rounded border flex items-center justify-center cursor-pointer ${
              state.acAutoMode && isPowered ? themeStyles.btnActive : themeStyles.btnIdle
            }`}
          >
            AUTO
          </button>
        ) : (
          <button
            type="button"
            {...instantPointerButton(onTurnOff)}
            className={`touch-none col-span-2 min-h-[24px] rounded border flex items-center justify-center cursor-pointer ${themeStyles.btnIdle}`}
          >
            OFF
          </button>
        )}
      </div>

      {/* SECOND ROW */}
      <div className={`grid grid-cols-12 gap-1 text-[9px] font-semibold ${themeStyles.btnLegend}`}>
        {climate.hasOutsideTempButton ? (
          <button
            type="button"
            {...instantPointerButton(onToggleOutsideTemp)}
            className={`touch-none col-span-4 min-h-[24px] rounded border flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              state.acShowOutsideTemp && isPowered ? themeStyles.btnActive : themeStyles.btnIdle
            }`}
            title="Show Outside Ambient Temperature on Climate Dash"
          >
            <span>OUTSIDE TEMP</span>
          </button>
        ) : (
          <div className="col-span-4 min-h-[24px] rounded border border-white/[0.06] bg-black/25 flex items-center justify-center font-mono-tabular text-slate-400">
            CAB {state.cabinTempC.toFixed(0)}°C
          </div>
        )}

        <button
          type="button"
          {...instantPointerButton(onCycleVentMode)}
          className={`touch-none col-span-3 min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer ${
            state.acVentMode === 'DEFROST' && isPowered
              ? 'bg-amber-500/25 border-amber-400/65 text-amber-200'
              : themeStyles.btnIdle
          }`}
          title="Cycle Vent Mode: Face / Bi-Level / Foot / Defrost"
        >
          <span>
            {state.acVentMode === 'DEFROST' ? 'DEFROST' : formatVentShort(state.acVentMode)}
          </span>
        </button>

        <button
          type="button"
          {...instantPointerButton(onToggleRecirc)}
          className={`touch-none col-span-3 min-h-[24px] rounded border flex items-center justify-center gap-0.5 cursor-pointer ${
            state.acRecirculate && isPowered ? themeStyles.btnActive : themeStyles.btnIdle
          }`}
          title="Recirculate Cabin Air vs Fresh Outside Air"
        >
          <span>{state.acRecirculate ? 'RECIRC' : 'FRESH'}</span>
        </button>

        {climate.hasMaxAc && onMaxAc ? (
          <button
            type="button"
            {...instantPointerButton(onMaxAc)}
            className={`touch-none col-span-2 min-h-[24px] rounded border flex items-center justify-center cursor-pointer ${
              hvacOn && state.acEnabled && state.acFanSpeed === maxFan && state.acSetTempC <= 17
                ? themeStyles.btnActive
                : themeStyles.btnIdle
            }`}
            title="Ford MAX A/C"
          >
            MAX
          </button>
        ) : (
          <button
            type="button"
            {...instantPointerButton(onTurnOff)}
            className={`touch-none col-span-2 min-h-[24px] rounded border flex items-center justify-center cursor-pointer ${
              !hvacOn ? 'bg-slate-700/40 border-white/15 text-slate-300' : themeStyles.btnIdle
            }`}
          >
            OFF
          </button>
        )}
      </div>
    </div>
  );
};
