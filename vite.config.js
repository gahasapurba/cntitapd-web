import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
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
  return out;
}
const storageProxy = {
  '/storage-proxy': {
    target: 'https://xarcxbfgeoetyhpqsick.supabase.co/storage/v1',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/storage-proxy/, '')
  }
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
