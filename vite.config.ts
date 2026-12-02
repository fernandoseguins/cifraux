import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativo para funcionar no GitHub Pages (/cifraux/) e em qualquer subpasta
export default defineConfig({
  base: './',
  plugins: [react()],
});
