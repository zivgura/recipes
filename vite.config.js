import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = env.VITE_BASE_PATH || '/'
  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'Recipes — המתכונים של זיו',
          short_name: 'Recipes',
          description: 'המתכונים של זיו',
          lang: 'he',
          dir: 'rtl',
          start_url: base,
          scope: base,
          id: base,
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#46C4AC',
          background_color: '#ffffff',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icons/maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        },
        workbox: {
          // Precache the app shell only; Google Drive / OAuth requests are never cached.
          globPatterns: ['**/*.{js,css,html,svg,png,webp,ico,woff2}'],
          globIgnores: ['**/googlee*.html', '**/privacy.html'],
          navigateFallback: `${base}index.html`,
          navigateFallbackDenylist: [/googlee.*\.html$/, /privacy\.html$/],
          cleanupOutdatedCaches: true,
          // Fonts come from Google Fonts; cache them so the app looks right offline.
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'google-fonts-styles' }
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-files',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: { statuses: [0, 200] }
              }
            }
          ]
        }
      })
    ],
    base
  }
})
