import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Two pages: the river street (index.html) and the whitebox play test (play.html).
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), play: resolve(import.meta.dirname, 'play.html') },
    },
  },
});
