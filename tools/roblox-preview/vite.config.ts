// A browser preview of the Roblox Creator Studio page against a LOCAL app 31.
//
//   cd selfstudy_roblox && AUTH_TOKEN=<VITE_AUTH_TOKEN> python app.py   (port 5000)
//   npx vite --config tools/roblox-preview/vite.config.ts
//   node tools/roblox-preview/shoot.mjs
//
// /roblox-tool needs an account and ai_feature, so nothing in the suite can see
// it. Only the registry lookup (services/config.ts, imported RELATIVELY, so an
// alias cannot catch it - a resolveId plugin does) and the auth store are
// stubbed; the view, the kit components, the service, the stylesheets and the
// backend are all real.
//   ?tab=studio|create|maps|guides|home   ?theme=<galaxy>   ?api=http://...
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';

const root = path.resolve(__dirname, '../..');
const stubConfig = path.resolve(__dirname, 'stubs/config.ts');

export default defineConfig({
  root: __dirname,
  envDir: root,
  base: './',
  plugins: [vue(), {
    name: 'roblox-preview-config',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && /src[\\/]services[\\/]/.test(importer) && (source === './config' || source === './config.ts')) return stubConfig;
      return null;
    },
  }],
  resolve: {
    alias: [
      { find: '@/store/auth', replacement: path.resolve(__dirname, 'stubs/auth.ts') },
      { find: '@/services/config', replacement: stubConfig },
      { find: '@', replacement: path.resolve(root, 'src') },
    ],
  },
  server: { port: 3341, host: '127.0.0.1' },
});
