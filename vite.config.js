import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'client',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Le front appelle /api/… : Vite transmet à l'API Express.
    // Même origine pour le navigateur, donc le cookie de session suit.
    proxy: { '/api': 'http://localhost:3001' },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
