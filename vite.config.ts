import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Ruta relativa: la app funciona en cualquier carpeta, también en GitHub Pages.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2}'],
        // Stockfish se guarda aparte, por trozos (src/ui/motorDelNavegador.ts).
        // Solo lo necesario: si falla un archivo, el navegador descarta la descarga entera.
        globIgnores: ['**/rubik-{arabic,cyrillic,hebrew,extra}*'],
      },
      manifest: {
        name: 'Entrenador de ajedrez',
        short_name: 'Entrenador',
        description: 'Juega con un maestro que te detiene en los errores graves.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#b8432f',
        theme_color: '#b8432f',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
