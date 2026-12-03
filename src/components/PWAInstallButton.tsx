import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { instantPointerButton } from '../utils/pointerControls';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        {...instantPointerButton(() => void install())}
        className="touch-none flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-xs font-medium hover:bg-sky-600/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          {...instantPointerButton(() => setShowIOSGuide(true))}
          className="touch-none flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg tex-abs-switch border border-white/[0.1] text-slate-200 text-xs font-medium hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl tex-console-panel border border-white/10 p-6 shadow-2xl overflow-hidden">
              <div className="h-1 -mx-6 -mt-6 mb-4 tex-walnut-trim opacity-85" />
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-semibold text-white">
                  Install Premio X Simulator
                </h3>
                <button
                  type="button"
                  {...instantPointerButton(() => setShowIOSGuide(false))}
                  aria-label="Close install guide"
                  className="touch-none min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                {...instantPointerButton(() => setShowIOSGuide(false))}
                className="touch-none mt-5 w-full min-h-[44px] rounded-xl tex-abs-switch border border-white/[0.1] text-sm font-medium text-white hover:border-white/25 transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
