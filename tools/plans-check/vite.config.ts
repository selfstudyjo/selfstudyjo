// Builds tools/plans-check/check.ts into something node can run, so the plans, prices and the free offer
// Products download picker and tab parsing can be verified without a browser.
// Replaces tools/sscdownloads-check.
//
//   npm run check:plans
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    // fileURLToPath, not .pathname: this workspace lives under a path with a
    // space in it, and .pathname hands back a percent-encoded string that the
    // resolver then cannot open.
    alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
  },
  build: {
    lib: { entry: 'tools/plans-check/check.ts', formats: ['es'], fileName: () => 'check.mjs' },
    outDir: 'tools/plans-check/dist',
    emptyOutDir: true,
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/] },
  },
});
