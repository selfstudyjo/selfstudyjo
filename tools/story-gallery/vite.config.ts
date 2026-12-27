import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } }, server: { fs: { allow: ['../..'] } } });
