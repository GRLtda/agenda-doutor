import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
const at = path => fileURLToPath(new URL(path, import.meta.url))

// Prévia isolada dos cabeçalhos das abas de Detalhes do paciente e da Galeria real, com a
// API da galeria simulada (tests/patient-tabs-preview/api.js). Não exige login nem banco.
// Uso: npm run dev:abas-paciente-preview -> http://127.0.0.1:5189/  (?vazio=1 galeria sem arquivos)
export default defineConfig({
  root: at('./tests/patient-tabs-preview/'),
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^@\/api\/anamnesis$/, replacement: at('./tests/patient-tabs-preview/anamnesis-api.js') },
      { find: /^@\/api\/consent-terms$/, replacement: at('./tests/patient-tabs-preview/consent-api.js') },
      { find: /^@\/api$/, replacement: at('./tests/patient-tabs-preview/api.js') },
      { find: 'vue-toastification', replacement: at('./src/lib/sonnerToastification.js') },
      { find: '@', replacement: at('./src') },
    ],
  },
  server: { host: '127.0.0.1', port: 5189, strictPort: true, fs: { allow: [at('./')] } },
})
