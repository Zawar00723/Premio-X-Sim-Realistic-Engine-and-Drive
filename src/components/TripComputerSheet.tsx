import React from 'react';
import { Gauge, RotateCcw, Wrench, X } from 'lucide-react';
import { getDefaultOdometerKm, getEngineSpec } from '../engine/engineCatalog';
import { EngineVariant, OdoMode, SimulatorState } from '../types/simulator';
import { instantPointerButton, scrollSafePointerButton } from '../utils/pointerControls';

interface TripComputerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  engineVariant: EngineVariant;
  state: SimulatorState;
  onSetOdoMode: (mode: OdoMode) => void;
  onResetTrip: (target: 'TRIP A' | 'TRIP B') => void;
  onResetService: () => void;
  onResetFactoryOdo: () => void;
}

function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const TripComputerSheet: React.FC<TripComputerSheetProps> = ({
  isOpen,
  onClose,
  engineVariant,
  state,
  onSetOdoMode,
  onResetTrip,
  onResetService,
  onResetFactoryOdo,
}) => {
  if (!isOpen) return null;

  const spec = getEngineSpec(engineVariant);
  const isPremio =
    engineVariant === '1ZZ-FE' ||
    engineVariant === '1ZZ-FE-4WD' ||
    engineVariant === '1NZ-FE' ||
    engineVariant === '1AZ-FSE';

  const factoryKm = getDefaultOdometerKm(engineVariant);
  const odoWhole = Math.floor(state.odometerKm).toLocaleString();
  const odoTenths = Math.floor((state.odometerKm * 10) % 10);

  const tripAAvgKmh =
    state.tripATimeSec > 5 ? (state.tripAKm / state.tripATimeSec) * 3600 : 0;
  const tripBAvgKmh =
    state.tripBTimeSec > 5 ? (state.tripBKm / state.tripBTimeSec) * 3600 : 0;

  const maxTripKmL =
    engineVariant === '1LR-V10' ? 6.1 : engineVariant === 'F140-V12' ? 6.2 : 45;
  const tripAKmL =
    state.tripAFuelL > 0.005 ? Math.min(maxTripKmL, state.tripAKm / state.tripAFuelL) : 0;
  const tripBKmL =
    state.tripBFuelL > 0.005 ? Math.min(maxTripKmL, state.tripBKm / state.tripBFuelL) : 0;

  const serviceFrac = Math.max(0, Math.min(1, state.serviceDueKm / 5000));
  const serviceDueNow = state.serviceDueKm <= 0;
  const serviceSoon = !serviceDueNow && state.serviceDueKm <= 500;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm touch-none"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto touch-pan-y no-scrollbar rounded-t-3xl sm:rounded-2xl tex-console-panel border border-white/10 p-5 sm:p-6 shadow-2xl relative overflow-x-hidden"
      >
        <div
          className={`h-1.5 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 mb-4 opacity-85 ${
            isPremio ? 'tex-walnut-trim' : 'tex-brushed-alloy'
          }`}
        />
        <div className="w-10 h-1 bg-slate-600/80 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Odometer & Trip Computer
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {spec.vehicleTitle} · Tap cluster stalk to cycle, hold to reset
            </p>
          </div>
          <button
            type="button"
            {...instantPointerButton(onClose)}
            aria-label="Close trip computer"
            className="touch-none min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl tex-abs-switch border border-white/[0.1] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Total Odometer & Cluster Mode Switcher */}
          <div className="rounded-xl bg-black/40 border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Gauge className="w-4 h-4 text-sky-400" />
                <span>Total Odometer</span>
              </div>
              <div className="font-mono-tabular text-xl font-bold text-white tracking-tight">
                {odoWhole}
                <span className="text-sky-400">.{odoTenths}</span>
                <span className="text-xs font-medium text-slate-400 ml-1">km</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Cluster display mode">
              {(['ODO', 'TRIP A', 'TRIP B'] as OdoMode[]).map((mode) => {
                const active = state.odoMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    {...scrollSafePointerButton(() => onSetOdoMode(mode))}
                    className={`touch-pan-y min-h-[40px] rounded-lg border text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                        : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trip A & Trip B Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Trip A */}
            <div
              className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                state.odoMode === 'TRIP A'
                  ? 'bg-sky-500/[0.07] border-sky-400/45'
                  : 'bg-black/35 border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 font-mono-tabular">
                  TRIP A {state.odoMode === 'TRIP A' ? '· Active' : ''}
                </span>
                <button
                  type="button"
                  {...scrollSafePointerButton(() => onResetTrip('TRIP A'))}
                  className="touch-pan-y min-h-[32px] px-2.5 rounded-lg tex-abs-switch border border-white/[0.1] text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-amber-400" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-white">
                {state.tripAKm.toFixed(1)}
                <span className="text-xs font-normal text-slate-400 ml-1">km</span>
              </div>
              <div className="grid grid-cols-2 gap-y-1 text-[11px] font-mono-tabular text-slate-400 pt-1 border-t border-white/[0.06]">
                <span>Avg Speed</span>
                <span className="text-right text-slate-200">{tripAAvgKmh.toFixed(1)} km/h</span>
                <span>Economy</span>
                <span className="text-right text-slate-200">{tripAKmL.toFixed(1)} km/L</span>
                <span>Fuel Used</span>
                <span className="text-right text-slate-200">{state.tripAFuelL.toFixed(2)} L</span>
                <span>Drive Time</span>
                <span className="text-right text-slate-200">{formatDuration(state.tripATimeSec)}</span>
              </div>
            </div>

            {/* Trip B */}
            <div
              className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                state.odoMode === 'TRIP B'
                  ? 'bg-sky-500/[0.07] border-sky-400/45'
                  : 'bg-black/35 border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 font-mono-tabular">
                  TRIP B {state.odoMode === 'TRIP B' ? '· Active' : ''}
                </span>
                <button
                  type="button"
                  {...scrollSafePointerButton(() => onResetTrip('TRIP B'))}
                  className="touch-pan-y min-h-[32px] px-2.5 rounded-lg tex-abs-switch border border-white/[0.1] text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-amber-400" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-white">
                {state.tripBKm.toFixed(1)}
                <span className="text-xs font-normal text-slate-400 ml-1">km</span>
              </div>
              <div className="grid grid-cols-2 gap-y-1 text-[11px] font-mono-tabular text-slate-400 pt-1 border-t border-white/[0.06]">
                <span>Avg Speed</span>
                <span className="text-right text-slate-200">{tripBAvgKmh.toFixed(1)} km/h</span>
                <span>Economy</span>
                <span className="text-right text-slate-200">{tripBKmL.toFixed(1)} km/L</span>
                <span>Fuel Used</span>
                <span className="text-right text-slate-200">{state.tripBFuelL.toFixed(2)} L</span>
                <span>Drive Time</span>
                <span className="text-right text-slate-200">{formatDuration(state.tripBTimeSec)}</span>
              </div>
            </div>
          </div>

          {/* Oil & Maintenance Service Interval */}
          <div className="rounded-xl bg-black/35 border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Wrench
                  className={`w-3.5 h-3.5 ${
                    serviceDueNow
                      ? 'text-red-400'
                      : serviceSoon
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                />
                <span>Oil & Service Interval</span>
              </div>
              <span
                className={`text-xs font-mono-tabular font-semibold ${
                  serviceDueNow
                    ? 'text-red-400'
                    : serviceSoon
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {serviceDueNow
                  ? `OVERDUE (${Math.abs(state.serviceDueKm).toFixed(0)} km)`
                  : `${Math.round(state.serviceDueKm).toLocaleString()} km left`}
              </span>
            </div>

            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  serviceDueNow
                    ? 'bg-red-500'
                    : serviceSoon
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.round(serviceFrac * 100)}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                {...scrollSafePointerButton(onResetFactoryOdo)}
                className="touch-pan-y min-h-[38px] px-3 rounded-lg tex-abs-switch border border-white/[0.08] text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
                title={`Reset odometer & trips back to ${factoryKm.toLocaleString()} km baseline`}
              >
                Restore {factoryKm.toLocaleString()} km
              </button>
              <button
                type="button"
                {...scrollSafePointerButton(onResetService)}
                className="touch-pan-y min-h-[38px] px-3 rounded-lg tex-abs-switch border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer"
              >
                Reset Service (5,000 km)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
