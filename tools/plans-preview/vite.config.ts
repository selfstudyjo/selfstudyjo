import { defineConfig } from 'vite'; import vue from '@vitejs/plugin-vue'; import path from 'path';
const at = (p: string) => path.resolve(__dirname, p);
export default defineConfig({
    root: __dirname, configFile: false, plugins: [vue()], cacheDir: at('../../node_modules/.vite-plans'),
    resolve: { alias: [
        { find: '@/services/subscription.service', replacement: at('stubs/subscription.ts') }, { find: '@/services/payment.service', replacement: at('stubs/payment.ts') },
        { find: '@/store/auth', replacement: at('stubs/auth.ts') }, { find: '@', replacement: at('../../src') } ] },
    server: { port: 3345, strictPort: true, host: '127.0.0.1', hmr: false, fs: { strict: false } },
});
