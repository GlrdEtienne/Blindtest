import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Le site est servi sur https://glrdetienne.github.io/Blindtest/
export default defineConfig({
  base: '/Blindtest/',
  plugins: [preact()],
  server: { host: '127.0.0.1', port: 5173 },
});
