// Builds the Self-Study ML JSON Model evaluation for node:
//   npx vite build --config tools/ssm-eval/vite.config.ts && node tools/ssm-eval/dist/eval.mjs [lang]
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
    lib: { entry: 'tools/ssm-eval/eval.ts', formats: ['es'], fileName: () => 'eval.mjs' },
    outDir: 'tools/ssm-eval/dist',
    emptyOutDir: true,
    minify: false,
    target: 'node20',
    rollupOptions: { external: [/^node:/] },
  },
});
