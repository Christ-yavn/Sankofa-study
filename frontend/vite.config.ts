import { webcrypto } from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Compatibilité Node 18 pour workbox-build / serialize-javascript
if (typeof globalThis.crypto === 'undefined') {
  (globalThis as unknown as { crypto: unknown }).crypto = webcrypto;
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['sankofa-logo.png', 'sankofa-logo-banner.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: "Sankofa Study — Tuteur Maths 1ère D (Côte d'Ivoire)",
        short_name: 'Sankofa Study',
        description:
          "Accompagnement scolaire 100 % hors-ligne en Mathématiques 1ère D (Côte d'Ivoire)",
        theme_color: '#111827',
        background_color: '#FFFFFF',
        display: 'standalone',
        lang: 'fr',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff,woff2,ttf,pdf}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          katex: ['katex'],
          dexie: ['dexie'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
