import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
const at = path => fileURLToPath(new URL(path, import.meta.url))

// Prévia isolada de Configurações → Membros da Equipe, com a tela e o store reais e uma
// API simulada em memória (tests/team-preview/api.js). Não exige login nem banco.
// Uso: npm run dev:equipe-preview -> http://127.0.0.1:5186/  (?erro=1 simula falhas; ?papel=recepcionista; ?tela=cargos; ?plano=basic; ?vagas=0)
export default defineConfig({
  root: at('./tests/team-preview/'),
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: [
      { find: '@/api/employees', replacement: at('./tests/team-preview/api.js') },
      { find: '@/api/permissions', replacement: at('./tests/team-preview/permissions-api.js') },
      { find: '@/api/units', replacement: at('./tests/team-preview/units-api.js') },
      { find: 'vue-toastification', replacement: at('./src/lib/sonnerToastification.js') },
      { find: '@', replacement: at('./src') },
    ],
  },
  server: { host: '127.0.0.1', port: 5186, strictPort: true, fs: { allow: [at('./')] } },
})
