import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function seoEnvironmentPlugin() {
  const isPreview =
    process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_ENV === 'development';

  return {
    name: 'indiadle-seo-env',
    transformIndexHtml(html) {
      const directive = isPreview ? 'noindex, nofollow' : 'index, follow';
      return html.replace(
        /<meta name="robots" content="[^"]*"\s*\/?>/,
        `<meta name="robots" content="${directive}" />`
      );
    },
    closeBundle() {
      if (!isPreview) return;
      const robotsPath = path.resolve(import.meta.dirname, 'dist', 'robots.txt');
      if (fs.existsSync(path.dirname(robotsPath))) {
        // Keep preview pages crawlable so bots can read the noindex, nofollow meta tag
        fs.writeFileSync(robotsPath, 'User-agent: *\nAllow: /\n');
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    seoEnvironmentPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'icon-192.png',
        'icon-512.png',
      ],
      manifest: {
        name: 'Indiadle — Daily Indian Geography Guessing Game',
        short_name: 'indiadle.',
        description:
          'A free daily Indian geography guessing game featuring interactive maps for Statele, Districtle, Cityle, and Tamilnadle.',
        theme_color: '#1C1612',
        background_color: '#1C1612',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'],
        // Ensure service worker navigation fallback never intercepts crawler/SEO endpoints
        navigateFallbackDenylist: [
          /^\/robots\.txt$/,
          /^\/sitemap\.xml$/,
          /^\/manifest\.webmanifest$/,
          /^\/og-image\.png$/,
          /^\/assets\//,
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    include: ['src/**/*.test.{js,jsx}', 'tests/unit/**/*.test.{js,jsx}'],
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          d3: ['d3-geo', 'd3-selection', 'd3-zoom', 'topojson-client'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
