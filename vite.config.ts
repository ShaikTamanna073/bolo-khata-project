import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the built site work on GitHub Pages, Vercel or Netlify.
export default defineConfig({ base: './', plugins: [react()], server: { port: 3000, strictPort: true } });
