// Preview of /languages with app 27 and the auth store stubbed. See main.ts.
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';

const root = path.resolve(__dirname, '../..');
export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [vue()],
  resolve: {
    alias: [
      { find: '@/services/languages.service', replacement: path.resolve(__dirname, 'stubs/languages.ts') },
      { find: '@/store/auth', replacement: path.resolve(__dirname, 'stubs/auth.ts') },
      { find: '@', replacement: path.resolve(root, 'src') },
    ],
  },
  server: { port: 3318, fs: { allow: [path.resolve(root, '..')] } },
});
