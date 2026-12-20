import React, { useEffect } from 'react';
import {
  ChevronLeft,
  Fan,
  Flame,
  Snowflake,
  Wind,
  X,
} from 'lucide-react';
import { EngineVariant, HvacVentMode, SimulatorState } from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { ClimateControlPanel } from './ClimateControlPanel';
import { instantPointerButton } from '../utils/pointerControls';

interface ClimateSidebarProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  state: SimulatorState;
  engineVariant: EngineVariant;
  ambientTempC: number;
  onToggleAc: () => void;
  onToggleAuto: () => void;
  onStepTemp: (deltaC: number) => void;
  onSetTempExact: (tempC: number) => void;
  onStepFan: (delta: number) => void;
  onSetFanExact: (level: number) => void;
  onCycleVentMode: () => void;
  onSetVentMode?: (mode: HvacVentMode) => void;
  onSetFrontDefrost: () => void;
  onToggleRearDefrost: () => void;
  onToggleRecirc: () => void;
  onSetRecircExact: (recirc: boolean) => void;
  onToggleOutsideTemp: () => void;
  onTurnOff: () => void;
  onMaxAc: () => void;
}

export const ClimateSidebar: React.FC<ClimateSidebarProps> = ({
  isOpen,
  onOpen,
  onClose,
  state,
  engineVariant,
  ambientTempC,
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
  const isPowered = state.ignition === 'ON' || state.ignition === 'START';
  const hvacOn = isPowered && state.acFanSpeed > 0;
  const isHeating =
    hvacOn &&
    (state.heaterStatus === 'HEATING' ||
      state.heaterStatus === 'WARMING' ||
      state.heaterStatus === 'COLD_AIR' ||
      state.acSetTempC >= 31.8);
  const isCooling = hvacOn && (state.acCompressorEngaged || state.acEnabled);

  // Escape key closes sidebar on desktop
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const tempShort = !hvacOn
    ? 'OFF'
    : state.acSetTempC <= 16.2
    ? 'COLD'
    : state.acSetTempC >= 31.8
    ? 'HOT'
    : `${Math.round(state.acSetTempC)}°`;

  return (
    <>
      {/* DESKTOP / TABLET DOCKED RIGHT-EDGE A/C BUTTON (Hidden < md where non-overlapping inline side dock is shown) */}
      {!isOpen && (
        <button
          type="button"
          {...instantPointerButton(onOpen)}
          aria-label="Open A/C & Climate Sidebar"
          title="Open A/C & Climate Menu"
          className={`touch-none hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-40 select-none cursor-pointer group flex-col items-center gap-1 py-2.5 pl-2 pr-1.5 rounded-l-2xl border border-r-0 backdrop-blur-md transition-all duration-200 active:scale-95 shadow-[-6px_0_24px_rgba(0,0,0,0.7)] ${
            isCooling
              ? 'bg-[#0b1915]/95 border-emerald-400/55 text-emerald-200'
              : isHeating
              ? 'bg-[#1c120b]/95 border-orange-400/55 text-orange-200'
              : 'bg-[#121722]/95 border-white/[0.18] text-slate-100 hover:border-sky-400/60'
          }`}
        >
          <span className="flex items-center text-sky-300 group-hover:-translate-x-0.5 transition-transform">
            <ChevronLeft className="w-3.5 h-3.5" />
          </span>

          <span className="relative flex items-center justify-center">
            {isHeating ? (
              <Flame className="w-4 h-4 text-orange-400" />
            ) : state.acCompressorEngaged ? (
              <Snowflake className="w-4 h-4 text-emerald-300" />
            ) : (
              <Fan
                className={`w-4 h-4 ${
                  hvacOn ? 'text-sky-300' : 'text-slate-200'
                }`}
              />
            )}
            <span
              className={`absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full ${
                state.acCompressorEngaged
                  ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)]'
                  : isHeating
                  ? 'bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.95)]'
                  : hvacOn
                  ? 'bg-sky-400'
                  : 'bg-slate-600'
              }`}
            />
          </span>

          <span className="font-mono-tabular text-[9.5px] font-bold tracking-tight leading-none">
            A/C
          </span>
          <span className="font-mono-tabular text-[8.5px] font-semibold opacity-85 leading-none">
            {tempShort}
          </span>
        </button>
      )}

      {/* BACKDROP OVERLAY */}
      {isOpen && (
        <div
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onClose();
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] transition-opacity duration-200 touch-none"
          aria-hidden="true"
        />
      )}

      {/* SLIDE-OUT A/C & CLIMATE CONTROL SIDEBAR */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-hidden={!isOpen}
        aria-label="Climate Control & A/C Sidebar"
        style={{
          transform: isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(100%, 0, 0)',
          transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`fixed top-0 right-0 bottom-0 z-50 w-[340px] sm:w-[390px] max-w-[92vw] tex-dash-vinyl border-l border-white/[0.12] shadow-[-16px_0_48px_rgba(0,0,0,0.85)] flex flex-col ${
          isOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Top Trim Accent */}
        <div
          className={`h-1 w-full opacity-85 ${
            spec.climate.theme === 'premio-green' ? 'tex-walnut-trim' : 'tex-brushed-alloy'
          }`}
        />

        {/* Sidebar Header */}
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg tex-abs-switch border border-white/[0.1] flex items-center justify-center shrink-0">
              {isHeating ? (
                <Flame className="w-4 h-4 text-orange-400" />
              ) : (
                <Snowflake
                  className={`w-4 h-4 ${
                    state.acCompressorEngaged ? 'text-emerald-300' : 'text-sky-300'
                  }`}
                />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-white truncate">
                A/C & Cabin Climate
              </h2>
              <p className="text-[10px] font-mono-tabular text-slate-400 truncate">
                {spec.climate.unitLabel} · {spec.vehicleTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            {...instantPointerButton(onClose)}
            aria-label="Close Climate Sidebar"
            className="touch-none min-h-[34px] min-w-[34px] rounded-xl tex-abs-switch border border-white/[0.1] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Full-Size OEM Climate Control Deck + Live Thermal Telemetry */}
        <div className="flex-1 overflow-y-auto touch-pan-y p-3.5 flex flex-col gap-3">
          {!isPowered && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs text-amber-200 font-medium">
              Turn ignition key to ON or start engine to power the A/C blower and compressor.
            </div>
          )}

          {/* Full Uncramped OEM Climate Unit */}
          <ClimateControlPanel
            state={state}
            engineVariant={engineVariant}
            ambientTempC={ambientTempC}
            compactMobile={false}
            onToggleAc={onToggleAc}
            onToggleAuto={onToggleAuto}
            onStepTemp={onStepTemp}
            onSetTempExact={onSetTempExact}
            onStepFan={onStepFan}
            onSetFanExact={onSetFanExact}
            onCycleVentMode={onCycleVentMode}
            onSetVentMode={onSetVentMode}
            onSetFrontDefrost={onSetFrontDefrost}
            onToggleRearDefrost={onToggleRearDefrost}
            onToggleRecirc={onToggleRecirc}
            onSetRecircExact={onSetRecircExact}
            onToggleOutsideTemp={onToggleOutsideTemp}
            onTurnOff={onTurnOff}
            onMaxAc={onMaxAc}
          />

          {/* Live Cabin & Compressor Telemetry */}
          <div className="rounded-xl tex-console-panel border border-white/[0.08] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-sky-400" />
                Cabin Thermal Telemetry
              </span>
              <span className="font-mono-tabular text-[11px] font-semibold text-slate-300">
                Comfort {Math.round(state.driverComfortScore)}%
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono-tabular text-center">
              <div className="rounded-lg bg-black/40 border border-white/[0.06] py-2 px-1.5">
                <div className="text-[9.5px] uppercase text-slate-400">Cabin</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {state.cabinTempC.toFixed(1)}°C
                </div>
              </div>
              <div className="rounded-lg bg-black/40 border border-white/[0.06] py-2 px-1.5">
                <div className="text-[9.5px] uppercase text-slate-400">Vent Air</div>
                <div
                  className={`text-sm font-bold mt-0.5 ${
                    state.acCompressorEngaged
                      ? 'text-emerald-300'
                      : state.heaterStatus === 'HEATING'
                      ? 'text-orange-300'
                      : 'text-sky-200'
                  }`}
                >
                  {hvacOn ? `${Math.round(state.ventAirTempC)}°C` : '--'}
                </div>
              </div>
              <div className="rounded-lg bg-black/40 border border-white/[0.06] py-2 px-1.5">
                <div className="text-[9.5px] uppercase text-slate-400">Outside</div>
                <div className="text-sm font-bold text-slate-200 mt-0.5">
                  {ambientTempC}°C
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
              <div className="rounded-lg bg-black/35 border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Compressor</span>
                <span
                  className={`font-semibold ${
                    state.acCompressorEngaged ? 'text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  {state.acCompressorEngaged
                    ? `ON (${state.acLoadNm.toFixed(1)} Nm)`
                    : 'IDLE'}
                </span>
              </div>
              <div className="rounded-lg bg-black/35 border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Clutch Trips</span>
                <span className="font-semibold text-slate-200">{state.acTripCount}</span>
              </div>
              <div className="rounded-lg bg-black/35 border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Coolant</span>
                <span
                  className={`font-semibold ${
                    state.coolantTempC >= 40 ? 'text-amber-300' : 'text-sky-300'
                  }`}
                >
                  {Math.round(state.coolantTempC)}°C
                </span>
              </div>
              <div className="rounded-lg bg-black/35 border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-slate-400">Glass Fog</span>
                <span
                  className={`font-semibold ${
                    state.windshieldFogLevel > 0.3 ? 'text-cyan-300' : 'text-slate-200'
                  }`}
                >
                  {Math.round(state.windshieldFogLevel * 100)}%
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 text-center mt-auto pt-2 flex items-center justify-center gap-1">
            <span>Tap</span>
            <span className="text-slate-200 font-semibold">×</span>
            <span>or outside to close</span>
          </p>
        </div>
      </aside>
    </>
  );
};
