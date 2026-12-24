import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrl = process.env.VITE_API_URL || env.VITE_API_URL || '/api';
  if (command === 'build' && apiUrl !== '/api') throw new Error('Production builds require VITE_API_URL=/api for the same-origin proxy.');
  return {
  plugins: [react(), tailwind()],
  server: { proxy: { '/api': { target: 'http://localhost:5000', changeOrigin: true } } },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.js'] }
  };
});
