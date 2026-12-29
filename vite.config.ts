import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relativ adresse: appen virker både på et eget domene og i en undermappe.
  base: './',
  plugins: [
    preact(),
    VitePWA({
      // 'prompt': en ny versjon tas aldri i bruk midt i en økt.
      registerType: 'prompt',
      includeAssets: ['ikon-180.png', 'ikon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'] },
      manifest: {
        id: './',
        name: 'Jevnt',
        short_name: 'Jevnt',
        description: 'Personlig treningsdagbok som virker uten nett',
        lang: 'nb',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0e1512',
        theme_color: '#0e1512',
        icons: [
          { src: 'ikon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'ikon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'ikon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts', 'privat/**/*.test.ts'] },
});
