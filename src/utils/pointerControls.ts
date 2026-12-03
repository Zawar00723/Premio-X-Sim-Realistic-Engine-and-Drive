import type React from 'react';

/**
 * Instant multitouch-safe pointer button handler.
 * Fires immediately on pointerdown (preventing Android WebView click synthesis / multitouch lockup)
 * while retaining Enter/Space keyboard activation.
 */
export function instantPointerButton(
  action: () => void,
  options?: { stopPropagation?: boolean; disabled?: boolean }
): {
  onPointerDown: (e: React.PointerEvent<HTMLElement | SVGElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement | SVGElement>) => void;
} {
  return {
    onPointerDown: (e) => {
      if (options?.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (options?.stopPropagation) e.stopPropagation();
      action();
    },
    onKeyDown: (e) => {
      if (options?.disabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (options?.stopPropagation) e.stopPropagation();
        action();
      }
    },
  };
}

const activeTapPointers = new WeakMap<
  EventTarget,
  { pointerId: number; startX: number; startY: number; moved: boolean }
>();

/**
 * Scroll-safe multitouch pointer button handler for buttons inside horizontally or vertically
 * scrollable bars/drawers. Allows native touch panning (pair with `touch-pan-x` / `touch-pan-y`,
 * NOT `touch-none`), suppresses activation if the finger swipes past the threshold or gets
 * canceled by native scrolling, and fires on `pointerup` for stationary taps.
 */
export function scrollSafePointerButton(
  action: () => void,
  options?: { stopPropagation?: boolean; disabled?: boolean; moveThresholdPx?: number }
): {
  onPointerDown: (e: React.PointerEvent<HTMLElement | SVGElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLElement | SVGElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLElement | SVGElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLElement | SVGElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement | SVGElement>) => void;
} {
  const threshold = options?.moveThresholdPx ?? 8;
  return {
    onPointerDown: (e) => {
      if (options?.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (options?.stopPropagation) e.stopPropagation();
      activeTapPointers.set(e.currentTarget, {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      });
    },
    onPointerMove: (e) => {
      const state = activeTapPointers.get(e.currentTarget);
      if (!state || state.pointerId !== e.pointerId || state.moved) return;
      if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) > threshold) {
        state.moved = true;
      }
    },
    onPointerUp: (e) => {
      const state = activeTapPointers.get(e.currentTarget);
      activeTapPointers.delete(e.currentTarget);
      if (options?.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!state || state.pointerId !== e.pointerId || state.moved) return;
      if (Math.hypot(e.clientX - state.startX, e.clientY - state.startY) > threshold) return;
      e.preventDefault();
      if (options?.stopPropagation) e.stopPropagation();
      action();
    },
    onPointerCancel: (e) => {
      const state = activeTapPointers.get(e.currentTarget);
      if (state && state.pointerId === e.pointerId) {
        activeTapPointers.delete(e.currentTarget);
      }
    },
    onKeyDown: (e) => {
      if (options?.disabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (options?.stopPropagation) e.stopPropagation();
        action();
      }
    },
  };
}

const activeRangePointers = new WeakMap<EventTarget, number>();

function computeSteppedRangeValue(
  el: HTMLInputElement,
  clientX: number,
  min: number,
  max: number,
  step: number
): number {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0) return min;
  const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  const raw = min + frac * (max - min);
  const safeStep = step > 0 ? step : 1;
  const stepped = Math.round((raw - min) / safeStep) * safeStep + min;
  // Avoid floating-point drift (e.g. 0.30000000000000004)
  const decimals = (safeStep.toString().split('.')[1] || '').length;
  const fixed = Number(stepped.toFixed(decimals));
  return Math.max(min, Math.min(max, fixed));
}

/**
 * Full Pointer Events + setPointerCapture bindings for <input type="range"> sliders
 * so sliding works reliably with multitouch on Android WebView.
 */
export function pointerRangeProps(
  min: number,
  max: number,
  step: number,
  onValueChange: (val: number) => void
): {
  onPointerDown: (e: React.PointerEvent<HTMLInputElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLInputElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLInputElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLInputElement>) => void;
  onLostPointerCapture: (e: React.PointerEvent<HTMLInputElement>) => void;
} {
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      activeRangePointers.set(e.currentTarget, e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported for this pointer
      }
      onValueChange(computeSteppedRangeValue(e.currentTarget, e.clientX, min, max, step));
    },
    onPointerMove: (e) => {
      if (activeRangePointers.get(e.currentTarget) !== e.pointerId) return;
      e.preventDefault();
      onValueChange(computeSteppedRangeValue(e.currentTarget, e.clientX, min, max, step));
    },
    onPointerUp: (e) => {
      if (activeRangePointers.get(e.currentTarget) !== e.pointerId) return;
      activeRangePointers.delete(e.currentTarget);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    },
    onPointerCancel: (e) => {
      if (activeRangePointers.get(e.currentTarget) === e.pointerId) {
        activeRangePointers.delete(e.currentTarget);
      }
    },
    onLostPointerCapture: (e) => {
      if (activeRangePointers.get(e.currentTarget) === e.pointerId) {
        activeRangePointers.delete(e.currentTarget);
      }
    },
  };
}
