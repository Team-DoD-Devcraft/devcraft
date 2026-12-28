/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  server: { proxy: { '/api/auth': { target: process.env.CENTRAL_AUTH_URL || 'https://localhost:5006', changeOrigin: false } } },
  plugins: [react()],
  test: {
    env: {
      VITE_ARENA_API_URL: process.env.VITE_ARENA_API_URL || 'http://127.0.0.1:5003',
    },
  },
});
