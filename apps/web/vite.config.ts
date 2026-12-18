import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { devRiotMock } from './scripts/dev-riot-mock.mjs';

const p = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

/**
 * The Content-Security-Policy the built app needs — nothing beyond its own origin.
 * `style-src 'unsafe-inline'` is required because bar widths and slider fills are
 * set through inline style attributes; there are no inline scripts, no data: URLs,
 * no web workers and no third-party hosts. `vite preview` sends this header so the
 * e2e run proves the policy is sufficient; nginx must send the same (see nginx.conf.example).
 */
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

// `@lolgv/engine` → the engine source (pure TS, no dependencies), bundled as its own chunk.
// `@model-doc`    → the engine's model write-up, rendered as the methodology page.
export default defineConfig({
  // devRiotMock: /api/* from anonymised fixtures on the dev server only (apply: 'serve'; see the file header).
  plugins: [react(), devRiotMock()],
  resolve: {
    alias: [
      { find: '@lolgv/engine', replacement: p('../../packages/engine/src/index.ts') },
      { find: /^@model-doc(\?.*)?$/, replacement: `${p('../../packages/engine/docs/model.md')}$1` },
      { find: /^@\//, replacement: `${p('./src')}/` },
    ],
  },
  server: {
    fs: { allow: ['../..'] },
    // GV_API=proxy npm run dev → the real backend (apps/api) instead of the mock.
    ...(process.env.GV_API === 'proxy' ? { proxy: { '/api': 'http://127.0.0.1:3300' } } : {}),
  },
  preview: {
    headers: {
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 400 },
});
