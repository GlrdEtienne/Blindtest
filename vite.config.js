import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Le site est servi sur https://glrdetienne.github.io/Blindtest/
export default defineConfig({
  base: '/Blindtest/',
  plugins: [preact()],
  // Numéro de version : l'hôte et les joueurs comparent le leur pour se mettre à jour.
  define: { __APP_VERSION__: JSON.stringify(String(Date.now())) },
  server: { host: '127.0.0.1', port: 5173 },
});
