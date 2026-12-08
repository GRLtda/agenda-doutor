import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
const at = path => fileURLToPath(new URL(path, import.meta.url))

// Prévia isolada dos controles (campos, selects, busca, período e botões lado a lado).
// Usa os componentes reais, sem autenticação nem API. Serve para conferir se todos
// têm a mesma altura, raio, borda e fundo (docs/Design System/controles.md).
// Uso: npm run dev:controles  ->  http://127.0.0.1:5185/
export default defineConfig({
  root: at('./tests/controls-preview/'),
  plugins: [vue(), tailwindcss()],
  resolve: { alias: [{ find: '@', replacement: at('./src') }] },
  server: { host: '127.0.0.1', port: 5185, strictPort: true, fs: { allow: [at('./')] } },
})
