import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
const at = path => fileURLToPath(new URL(path, import.meta.url))

// Prévia isolada da Sidebar real (recolhida/expandida, submenu flutuante), com router em
// memória e sem login nem API. Uso: npm run dev:sidebar-preview -> http://127.0.0.1:5188/
// (?recolhida=0 abre expandida; ?erro-whatsapp=1 mostra a bolinha de alerta em Marketing)
export default defineConfig({
  root: at('./tests/sidebar-preview/'),
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: [
      { find: 'vue-toastification', replacement: at('./src/lib/sonnerToastification.js') },
      { find: '@', replacement: at('./src') },
    ],
  },
  server: { host: '127.0.0.1', port: 5188, strictPort: true, fs: { allow: [at('./')] } },
})
