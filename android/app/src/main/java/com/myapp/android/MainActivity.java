package com.myapp.android;

import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
import org.json.JSONArray;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new PremioHapticsBridge(this), "PremioHaptics");
        }
    }

    private static class PremioHapticsBridge {
        private final Vibrator vibrator;

        PremioHapticsBridge(Context context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                this.vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                this.vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            }
        }

        private void emitEffect(VibrationEffect effect) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                VibrationAttributes attrs = VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH);
                vibrator.vibrate(effect, attrs);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(effect);
            }
        }

        @JavascriptInterface
        public void vibrate(long durationMs) {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            long ms = Math.max(1L, Math.min(2000L, durationMs));
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    emitEffect(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(ms);
                }
            } catch (Exception ignored) {
                // Ignore device vibrator errors
            }
        }

        @JavascriptInterface
        public void vibratePattern(String jsonArray) {
            if (vibrator == null || !vibrator.hasVibrator() || jsonArray == null) return;
            try {
                JSONArray arr = new JSONArray(jsonArray);
                int len = arr.length();
                if (len <= 0) return;
                if (len == 1) {
                    vibrate(arr.optLong(0, 16L));
                    return;
                }
                // Web Vibration API starts with vibrate duration; Android waveform starts with initial delay.
                long[] timings = new long[len + 1];
                timings[0] = 0L;
                for (int i = 0; i < len; i++) {
                    timings[i + 1] = Math.max(0L, Math.min(2000L, arr.optLong(i, 0L)));
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    emitEffect(VibrationEffect.createWaveform(timings, -1));
                } else {
                    vibrator.vibrate(timings, -1);
                }
            } catch (Exception ignored) {
                // Ignore malformed pattern or vibrator errors
            }
        }
    }
}
