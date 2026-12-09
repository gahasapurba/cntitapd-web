import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

// Production headers from netlify.toml ([[headers]] for "/*"), reused by `vite preview` for CSP tests
function netlifyHeaders() {
  const toml = readFileSync(new URL('./netlify.toml', import.meta.url), 'utf8');
  const block = toml.split('[headers.values]')[1] || '';
  const out = {};
  for (const line of block.split('\n')) {
    const m = line.match(/^\s*([A-Za-z-]+)\s*=\s*"(.*)"\s*$/);
    if (m) out[m[1]] = m[2];
    else if (line.trim().startsWith('[')) break;
  }
  // Preview runs on http://localhost: Safari/WebKit (unlike Chrome) also upgrades localhost to https, which
  // leaves the page blank. Production is https, so dropping only this directive keeps the test CSP equal.
  if (out['Content-Security-Policy']) out['Content-Security-Policy'] = out['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
  return out;
}
const storageProxy = {
  '/storage-proxy': {
    target: 'https://xarcxbfgeoetyhpqsick.supabase.co/storage/v1',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/storage-proxy/, '')
  }
};


// Public content tables are cached for offline reading (same approach as Bapekkris); private tables
// (submissions, RSVPs, draws, admin, logs) are never cached.

const pwa = VitePWA({
  registerType: 'autoUpdate',
  injectRegister: false,
  includeAssets: ['icons/apple-touch-icon.png', 'fonts/plus-jakarta-sans-latin-wght.woff2'],
  manifest: {
    name: 'CNT IT APD — Culture Network Team',
    short_name: 'CNT IT APD',
    description: 'Portal Culture Network Team Group IT Application Delivery Bank Mandiri: acara, galeri, kudos, aspirasi, dan formulir.',
    lang: 'id',
    start_url: '/?source=pwa#home',
    scope: '/',
    display: 'standalone',
    background_color: '#f3f5f9',
    theme_color: '#0a3e80',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ],
    shortcuts: [
      { name: 'Acara', url: '/#event', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Kudos', url: '/#kudos', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Formulir', url: '/#form', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] }
    ]
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,woff2}', 'icons/*.png', 'assets/web/*.webp'],
    // Admin-only and on-demand chunks (PDF/PNG export, QR scanner, admin portal, stats, card
    // generator images) load from the network when used, keeping the first install light.
    globIgnores: ['**/exportPdf-*.js', '**/html2canvas*.js', '**/html2pdf*.js', '**/jspdf*.js', '**/index.es-*.js', '**/purify.es-*.js', '**/jsQR-*.js', '**/AdminPortal-*.js', '**/EventStatsPage-*.js', 'wellbeing/**'],
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/storage-proxy\//],
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        // Latest data when online; the last copy when offline. Only visitor (anon) requests are
        // cached: a signed-in admin's responses can hold admin-only data (e.g. WhatsApp numbers,
        // unpublished kudos), so they are never stored on the device.
        // (The function is copied into the service worker as text, so it must not use outer variables.)
        urlPattern: ({ url, request }) => /^https:\/\/[a-z0-9]+\.supabase\.co\/rest\/v1\/(tenures|tenure_roles|departments|divisions|members|events|galleries|kudos|forms|faqs|brand_assets|page_settings)(\?|$)/.test(url.href)
          && request.headers.get('authorization') === `Bearer ${request.headers.get('apikey')}`,
        handler: 'NetworkFirst',
        method: 'GET',
        options: { cacheName: 'konten-publik', networkTimeoutSeconds: 4, expiration: { maxEntries: 120, maxAgeSeconds: 30 * 24 * 3600 } }
      },
      {
        // Photos and files: served from the device after the first view (also saves Supabase egress).
        urlPattern: /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//,
        handler: 'StaleWhileRevalidate',
        options: { cacheName: 'media', expiration: { maxEntries: 150, maxAgeSeconds: 30 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } }
      }
    ]
  }
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pwa],
  server: { proxy: storageProxy },
  preview: { proxy: storageProxy, headers: netlifyHeaders() },
  test: {
    // Unit tests only; supabase/tests/rls.test.mjs is a standalone script (npm run test:rls)
    include: ['src/**/*.test.{js,ts,jsx,tsx}']
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-icons': ['lucide-react']
        }
      }
    }
  }
});
