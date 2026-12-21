// npm run build:skills-kit -> ../_desktopkit/kit/ui/skills.mjs (then node _desktopkit/sync.mjs copies it into every kit app)
import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
export default defineConfig({
  // NEVER copy the website public/ (exams, games, roblox...) into the kit: a library build copies publicDir by default.
  publicDir: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } },
  build: {
    lib: { entry: fileURLToPath(new URL('./entry.ts', import.meta.url)), formats: ['es'], fileName: () => 'skills.mjs' },
    outDir: fileURLToPath(new URL('../../../_desktopkit/kit/ui', import.meta.url)), emptyOutDir: false, minify: false,
  },
});
