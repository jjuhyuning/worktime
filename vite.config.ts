import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages: https://<user>.github.io/worktime/
export default defineConfig({
  base: './',
  plugins: [react()],
});
