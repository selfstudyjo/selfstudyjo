import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
    root: fileURLToPath(new URL('.', import.meta.url)), configFile: false, publicDir: false,
    cacheDir: fileURLToPath(new URL('../../node_modules/.vite-hardware', import.meta.url)),
    server: { port: 3344, strictPort: true, host: '127.0.0.1', hmr: false, fs: { strict: false } },
});
