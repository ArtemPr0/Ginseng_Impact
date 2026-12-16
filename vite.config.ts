import { defineConfig } from 'vite';
import { buildId } from './scripts/build-id.mjs';

export default defineConfig(({ command }) => ({
  // Relative asset paths: itch serves the game from a subfolder (html-classic.itch.zone/html/<id>/), where /assets 404s.
  base: './',
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 800 },
  // Multiplayer: only the same build plays together (net/Protocol NET_VERSION).
  define: { __NET_BUILD__: JSON.stringify(command === 'build' ? buildId() : 'dev') },
}));
