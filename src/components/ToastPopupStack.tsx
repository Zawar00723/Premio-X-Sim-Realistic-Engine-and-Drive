import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Info,
  Snowflake,
  X,
  Zap,
} from 'lucide-react';

export type ToastTone = 'info' | 'warn' | 'danger' | 'cool' | 'success';

export interface PopupToast {
  id: string;
  text: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastPopupStackProps {
  toasts: PopupToast[];
  onDismiss: (id: string) => void;
}

const TONE_STYLES: Record<
  ToastTone,
  {
    card: string;
    iconColor: string;
    btn: string;
  }
> = {
  danger: {
    card: 'bg-[#1a0b0e]/95 border-red-400/60 text-red-100 shadow-[0_12px_30px_rgba(127,29,29,0.45)]',
    iconColor: 'text-red-400',
    btn: 'bg-red-500/25 border-red-400/60 text-red-100 hover:bg-red-500/35',
  },
  warn: {
    card: 'bg-[#18130a]/95 border-amber-400/55 text-amber-100 shadow-[0_12px_30px_rgba(120,53,15,0.4)]',
    iconColor: 'text-amber-400',
    btn: 'bg-amber-500/25 border-amber-400/60 text-amber-100 hover:bg-amber-500/35',
  },
  cool: {
    card: 'bg-[#091522]/95 border-sky-400/50 text-sky-100 shadow-[0_12px_30px_rgba(12,74,110,0.4)]',
    iconColor: 'text-sky-400',
    btn: 'bg-sky-500/25 border-sky-400/60 text-sky-100 hover:bg-sky-500/35',
  },
  success: {
    card: 'bg-[#091913]/95 border-emerald-400/50 text-emerald-100 shadow-[0_12px_30px_rgba(6,78,59,0.4)]',
    iconColor: 'text-emerald-400',
    btn: 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100 hover:bg-emerald-500/35',
  },
  info: {
    card: 'bg-[#0e131d]/95 border-white/15 text-slate-100 shadow-[0_12px_28px_rgba(0,0,0,0.7)]',
    iconColor: 'text-sky-300',
    btn: 'bg-white/10 border-white/20 text-slate-100 hover:bg-white/20',
  },
};

function renderToastIcon(tone: ToastTone, text: string, iconColor: string) {
  const lower = text.toLowerCase();
  if (lower.includes('heater') || lower.includes('hot') || lower.includes('warm')) {
    return <Flame className={`w-4 h-4 shrink-0 ${iconColor}`} />;
  }
  if (lower.includes('a/c') || lower.includes('snow') || lower.includes('cold') || lower.includes('freez')) {
    return <Snowflake className={`w-4 h-4 shrink-0 ${iconColor}`} />;
  }
  if (lower.includes('battery') || lower.includes('jumper') || lower.includes('glow')) {
    return <Zap className={`w-4 h-4 shrink-0 ${iconColor}`} />;
  }
  if (tone === 'danger' || tone === 'warn') {
    return <AlertTriangle className={`w-4 h-4 shrink-0 ${iconColor}`} />;
  }
  if (tone === 'success') {
    return <CheckCircle2 className={`w-4 h-4 shrink-0 ${iconColor}`} />;
  }
  return <Info className={`w-4 h-4 shrink-0 ${iconColor}`} />;
}

export const ToastPopupStack: React.FC<ToastPopupStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-2 inset-x-0 md:inset-x-auto md:right-4 md:bottom-4 z-40 pointer-events-none flex flex-col items-center md:items-end gap-1 px-2 sm:px-3 pb-safe"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const st = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              onDismiss(toast.id);
            }}
            className={`pointer-events-auto touch-none animate-toast-in w-full max-w-[320px] sm:max-w-[380px] rounded-xl border backdrop-blur-md px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2 cursor-pointer ${st.card}`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {renderToastIcon(toast.tone, toast.text, st.iconColor)}
              <span className="text-[11px] sm:text-[13px] font-medium leading-snug line-clamp-2">
                {toast.text}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    toast.onAction?.();
                    onDismiss(toast.id);
                  }}
                  className={`touch-none min-h-[26px] px-2.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${st.btn}`}
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onDismiss(toast.id);
                }}
                aria-label="Dismiss notification"
                className="touch-none w-6 h-6 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
