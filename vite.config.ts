import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  server: { proxy: { '/api/auth': { target: process.env.CENTRAL_AUTH_URL || 'https://localhost:5006', changeOrigin: false } } },
  plugins: [react()],
});
