import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// base './' lets the same build run from the server, from a static host, or inside the mobile apps.
export default defineConfig({ plugins: [react()], base: './', build: { outDir: 'dist', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 } });
