import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // On és l'API. En local: http://localhost:8000. Dins de Docker ho posa docker-compose.yml.
  const apiTarget = env.VITE_PROXY_TARGET || 'http://localhost:8000'

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'OnPara',
          short_name: 'OnPara',
          description: 'El retard real del teu tren de Rodalies',
          lang: 'ca',
          start_url: '/',
          display: 'standalone',
          background_color: '#F4F2EE',
          theme_color: '#16181D',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Les crides a l'API sempre van a la xarxa, mai a la memòria cau
          navigateFallbackDenylist: [/^\/api/, /^\/ws/],
        },
      }),
    ],
    server: {
      // Dins de Docker (Windows) els canvis de fitxers només es detecten preguntant
      watch: env.VITE_POLLING === '1' ? { usePolling: true, interval: 300 } : undefined,
      proxy: {
        // /api/health → http://localhost:8000/health
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
        // WebSockets del temps real (RF-34)
        '/ws': { target: apiTarget, ws: true, changeOrigin: true },
      },
    },
  }
})
