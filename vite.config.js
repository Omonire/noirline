import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local development: Vite serves the React app on :5173 and forwards /api
// (HTTP and WebSocket) to the Express server on :3001.
// Production on Vercel: vercel.json sends /api/* to api/index.js and every
// other path to the built React app. No proxy is used there.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
