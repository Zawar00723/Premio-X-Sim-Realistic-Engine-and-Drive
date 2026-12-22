import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function pwaDevSafetyPlugin(): Plugin {
  const SAFE_ID = '\0pwa-dev-noop';
  return {
    name: 'pwa-dev-safety-noop',
    apply: 'serve',
    enforce: 'pre',
    resolveId(id) {
      if (id === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
        return SAFE_ID;
      }
      return null;
    },
    load(id) {
      if (id === SAFE_ID) {
        return `export default function registerDevSW() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        if (reg.active?.scriptURL.includes('dev-sw') || reg.active?.scriptURL.endsWith('/sw.js') || reg.installing?.scriptURL.includes('dev-sw') || reg.installing?.scriptURL.endsWith('/sw.js') || reg.waiting?.scriptURL.includes('dev-sw') || reg.waiting?.scriptURL.endsWith('/sw.js')) {
          reg.unregister();
        }
      });
    }).catch(() => {});
  }
}`;
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && (req.url.startsWith('/dev-sw.js') || req.url === '/sw.js' || req.url.startsWith('/sw.js?'))) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>{self.registration.unregister().then(()=>self.clients.matchAll()).then(cs=>cs.forEach(c=>c.navigate(c.url))).catch(()=>{});});"
          );
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      pwaDevSafetyPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: '2006 Toyota Premio X Engine Simulator',
          short_name: 'Premio X Sim',
          description: 'Authentic 2006 Toyota Premio X engine, starter motor, 4-speed torque converter transmission, cold start, and Optitron gauge cluster simulator.',
          theme_color: '#090b0f',
          background_color: '#090b0f',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/assets\//, /^\/audio\//],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      target: 'es2020',
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
