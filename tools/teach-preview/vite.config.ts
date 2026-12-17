import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';
export default defineConfig({
  root: __dirname, base: './', plugins: [vue()],
  resolve: { alias: [{ find: '@', replacement: path.resolve(__dirname, '../../src') }] },
  server: { port: 3319 },
});
