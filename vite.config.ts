import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// GitHub Pages serves the site at /<repo>/. Override with BASE=/ for other hosts.
const base = process.env.BASE ?? '/ines/';

export default defineConfig({
  base,
  resolve: { alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) } },
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'prompt', // never reload the page under unsaved work
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Inès',
        short_name: 'Inès',
        description: 'A personal sanctuary for life, writing and rest.',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#14201b',
        theme_color: '#14201b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { navigateFallback: `${base}index.html`, globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] }
    })
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] }
});
