import { createServer, defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
const at = path => fileURLToPath(new URL(path, import.meta.url))

// Prévia do sistema inteiro (menu, topo e todas as telas reais) com API simulada em memória
// (tests/system-preview/). Sem login nem banco: nada sai do PC. Serve para revisão visual.
// Uso: npm run dev:system-preview -> http://127.0.0.1:5191/#/atendimentos (antes e depois)
// "Depois" é o código atual (5191); "Antes" é o código do commit abaixo, o último antes do redesenho (5192).
const BEFORE = 'cbdea0a77b517be235940854b8d3287c27348d9e'
const beforeDir = `./tests/system-preview/antes-${BEFORE.slice(0, 7)}.local/` // *.local já é ignorado pelo git

// Navegador que fecha a conexão de repente não derruba a prévia dos outros.
if (!process.listenerCount('uncaughtException')) process.on('uncaughtException', error => { if (error.code === 'ECONNRESET') return; console.error(error); process.exit(1) })

function extractBefore() {
  const dir = at(beforeDir)
  if (existsSync(`${dir}pronto.local`)) return
  mkdirSync(dir, { recursive: true })
  execFileSync('git', ['archive', '--output', `${dir}src.tar`, BEFORE, 'src', 'assets', 'package.json', 'CHANGELOG.md'], { cwd: at('./') })
  execFileSync('tar', ['-xf', 'src.tar'], { cwd: dir })
  rmSync(`${dir}src.tar`)
  mkdirSync(`${dir}pronto.local`)
}

const beforeServer = {
  name: 'previa-antes',
  async configureServer(server) {
    extractBefore()
    const before = await createServer({ configFile: false, ...config(`${beforeDir}src`, 5192) })
    await before.listen()
    server.httpServer?.once('close', () => before.close())
  },
}

// O Tailwind só procura classes na pasta da prévia; sem isto, telas que usam classes dele saem quebradas.
const tailwindSource = {
  name: 'previa-tailwind',
  enforce: 'pre',
  transform: (code, id) => (/src\/assets\/css\/global\.css$/.test(id) ? code.replace('@import "tailwindcss";', '@import "tailwindcss";\n@source "../../";') : undefined),
}

function config(src, port, plugins = []) {
  return {
    root: at('./tests/system-preview/'),
    publicDir: at('./public'),
    cacheDir: at(`./node_modules/.vite-previa-${port}`),
    plugins: [tailwindSource, vue(), tailwindcss(), ...plugins],
    resolve: {
      alias: [
        { find: '@/features/chat/chatRealtime', replacement: at('./tests/chat-preview/realtime.js') },
        { find: '@/api/chat', replacement: at('./tests/chat-preview/api.js') },
        { find: '@/api/funnel', replacement: at('./tests/chat-preview/api-funnel.js') },
        { find: '@', replacement: at(src) },
      ],
    },
    optimizeDeps: { entries: ['app.html'] },
    server: { host: '127.0.0.1', port, strictPort: true, fs: { allow: [at('./')] } },
  }
}

export default defineConfig(config('./src', 5191, [beforeServer]))
