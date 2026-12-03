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
              ) : isMechanicalHonda ? (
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
