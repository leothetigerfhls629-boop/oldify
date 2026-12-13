import { defineConfig } from 'vite';
import { resolve } from 'node:path';
// base './' lets the built site work from any folder, such as GitHub Pages.
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), get: resolve(import.meta.dirname, 'get/index.html'), watch: resolve(import.meta.dirname, 'watch/index.html'), privacy: resolve(import.meta.dirname, 'privacy/index.html') } } }
});
