import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
/// <reference types="vitest/config" />

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Single source of truth for the version: package.json.
  // Injected into the app as APP_VERSION so src/config.ts never goes stale.
  const pkgVersion: string = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')
  ).version;
  const envBase = (
    process.env.BASE_PATH ||
    env.BASE_PATH ||
    process.env.BASE_URL ||
    env.BASE_URL ||
    ''
  ).trim();
  const rawBase = envBase || '/';
  // Use absolute base '/' in development to prevent issues with Vite middleware and PWA dev-sw.
  // In production builds, use the configured relative or absolute base path.
  const base = command === 'serve' ? '/' : rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const disableHmr = process.env.DISABLE_HMR === 'true' || env.DISABLE_HMR === 'true';
  return {
    define: {
      'import.meta.env.APP_VERSION': JSON.stringify(pkgVersion),
    },
    base,
    plugins: [
      ...(disableHmr
        ? [
            {
              name: 'disable-hmr-client-ws',
              apply: 'serve' as const,
              enforce: 'post' as const,
              transform(code: string, id: string) {
                if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
                  return code
                    .replace(
                      'transport.connect(createHMRHandler(handleMessage));',
                      '/* HMR WebSocket connection disabled via DISABLE_HMR=true */',
                    )
                    .replace('wsTransport.send(data);', '/* HMR disabled */');
                }
              },
            },
          ]
        : []),
      react(),
      tailwindcss(),
      {
        name: 'github-pages-spa-fallback',
        apply: 'build',
        closeBundle() {
          const indexPath = path.resolve(__dirname, 'dist', 'index.html');
          const notFoundPath = path.resolve(__dirname, 'dist', '404.html');
          try {
            if (fs.existsSync(indexPath)) {
              fs.copyFileSync(indexPath, notFoundPath);
            }
          } catch (e) {
            // Non-critical fallback
          }
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon.svg',
          'favicon-16x16.png',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-192x192.png',
          'pwa-maskable-512x512.png',
          'fonts/Inter-Regular.ttf',
          'fonts/Inter-Bold.ttf',
          'fonts/Inter-Italic.ttf',
        ],
        manifest: {
          id: './',
          name: 'Kytario Print Customizer',
          short_name: 'Kytario',
          description:
            'Transform your Kytario songbook into print-ready PDF pages with automatic Table of Contents and clean formatting.',
          lang: 'en',
          dir: 'ltr',
          theme_color: '#18181b',
          background_color: '#18181b',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'any',
          categories: ['music', 'utilities', 'productivity'],
          start_url: './',
          scope: './',
          shortcuts: [
            {
              name: 'Open Songbook',
              short_name: 'Open',
              description: 'Open or customize a songbook offline or online',
              url: './',
              icons: [
                {
                  src: 'pwa-192x192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
          ],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: 'apple-touch-icon.png',
              sizes: '180x180',
              type: 'image/png',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          // Workbox's production mode invokes @rollup/plugin-terser, whose worker threads
          // can exit prematurely in some Node/container environments. Use development mode
          // with dev logs disabled so SW generation completes reliably without terser workers.
          mode: 'development',
          disableDevLogs: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,ttf,webmanifest}'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//, /\/[^/?]+\.[^/]+$/],
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/proxy/kytario') ||
                (url.hostname.endsWith('.workers.dev') && url.pathname.includes('kytario')),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'kytario-songbook-api-cache',
                networkTimeoutSeconds: 6,
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/fontsource\/fonts\/inter.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'cdn-inter-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    build: {
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'react-vendor';
            }
            if (
              id.includes('node_modules/@primer/') ||
              id.includes('node_modules/@lit-labs/') ||
              id.includes('node_modules/@github/') ||
              id.includes('node_modules/@oddbird/')
            ) {
              return 'primer-vendor';
            }
          },
        },
      },
    },
    resolve: {
      dedupe: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        '@primer/react',
        '@primer/octicons-react',
      ],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom/client',
        '@primer/react',
        '@primer/octicons-react',
        'jszip',
        'qrcode',
        'pdf-lib',
        '@pdf-lib/fontkit',
      ],
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: !disableHmr,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: disableHmr ? null : {},
    },
    test: {
      environment: 'node',
      globals: true,
      include: ['src/**/*.test.{ts,tsx}'],
    },
  };
});
