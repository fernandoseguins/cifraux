import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativo para funcionar no GitHub Pages (/cifraux/) e em qualquer subpasta
export default defineConfig({
  base: './',
  plugins: [react()],
  // o SDK do Firebase (~580 kB) fica num arquivo separado, carregado só quando a banda é usada
  build: { chunkSizeWarningLimit: 700 },
});
