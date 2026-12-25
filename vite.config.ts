import { defineConfig, type Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'
import { rmSync } from 'node:fs'
import vueDevTools from 'vite-plugin-vue-devtools'
import { createHash } from 'node:crypto'
import { VitePWA } from 'vite-plugin-pwa'

// Match the production /health rewrite in dev and local build previews.
const healthEndpoint = (): Plugin => {
  const rewriteHealth = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const pathname = req.url?.split('?')[0]
    if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/health' || pathname === '/health.json')) {
      if (pathname === '/health') req.url = '/health.json'
      res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate')
    }
    next()
  }
  return {
    name: 'health-endpoint',
    configureServer(server) { server.middlewares.use(rewriteHealth) },
    configurePreviewServer(server) { server.middlewares.use(rewriteHealth) },
  }
}

// Arquivo interno que pode existir na pasta local `public`: nunca vai para a versão publicada.
const dropInternalFiles = (): Plugin => {
  let outDir = 'dist'
  return {
    name: 'drop-internal-files',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir) },
    closeBundle() { rmSync(path.join(outDir, 'proposta-comercial.html'), { force: true }) },
  }
}

// Data e hora da geração, enviada à API em X-App-Version. Fica no index.html, e não no código, para uma nova
// publicação não mudar o nome de todos os arquivos e derrubar o cache. Ver docs/autenticacao.md.
const appVersion = (): Plugin => ({
  name: 'app-version',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { name: 'app-version', content: `${new Date().toISOString().slice(0, 16)}Z` }, injectTo: 'head' },
  ],
})

export default defineConfig({
  plugins: [
    healthEndpoint(),
    dropInternalFiles(),
    appVersion(),
    vue({
      template: {
        compilerOptions: {},
      },
      customElement: false,
      script: {
        getHash: (content) => createHash('sha256').update(content).digest('hex'),
      },
    }),
    tailwindcss(),
    vueDevTools(),
    VitePWA({
      registerType: 'autoUpdate',
      // O registro fica em src/services/serviceWorker.js, que trata a falha.
      injectRegister: null,
      includeAssets: ['logo_brand.png', 'logo_brand.svg'],
      manifest: {
        name: 'Agenda Doutor',
        short_name: 'Agenda Doutor',
        description: 'Agenda Doutor - Agendamentos e consultas.',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: './logo_brand.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: './logo_brand.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: [
          {
            src: './screenshot-desktop.png',
            sizes: '1280x720',
            type: 'image/png',
            form_factor: 'wide',
            label: 'Agenda Doutor - Dashboard',
          },
          {
            src: './screenshot-mobile.png',
            sizes: '540x720',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Agenda Doutor - Mobile',
          },
        ],
      },

      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: [],
        navigateFallback: null,
        clientsClaim: true,
        skipWaiting: true,
      },
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Dependências usadas só dentro de telas carregadas sob demanda (ex.: atendimento em andamento).
  // Sem pré-otimização, o Vite as descobre tarde, recria o cache e a tela falha ao carregar
  // com "Unhandled error during execution of async component loader".
  optimizeDeps: {
    include: ['@tiptap/extension-bubble-menu', 'html-to-image'],
  },
  build: {
    chunkSizeWarningLimit: 1000,
    // Bandeiras ficam em arquivos próprios: embutidas no código, somavam 268 KB em toda tela com telefone.
    assetsInlineLimit: (filePath) => (/[\\/]assets[\\/]flags[\\/]/.test(filePath) ? false : undefined),
  },
})
