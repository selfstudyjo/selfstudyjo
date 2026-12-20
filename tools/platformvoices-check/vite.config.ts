// Builds tools/platformvoices-check/check.ts for node: the platform-voice selection rules.
//
//   npm run check:platformvoices
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } },
  build: {
    lib: { entry: 'tools/platformvoices-check/check.ts', formats: ['es'], fileName: () => 'check.mjs' },
    outDir: 'tools/platformvoices-check/dist',
    emptyOutDir: true,
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/] },
  },
});
