import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
const at = path => fileURLToPath(new URL(path, import.meta.url))

// Prévia isolada do Chat do WhatsApp (tela Marketing → Chat e balão flutuante), com os componentes
// e a store reais e uma API + tempo real simulados em memória (tests/chat-preview/). Sem login nem banco.
// Uso: npm run dev:chat-preview -> http://127.0.0.1:5190/
//   ?papel=recepcionista  perfil sem transferir/gerenciar   ?wa=off  WhatsApp desconectado
//   ?erro=1  envio falha com o motivo da API                 ?vazio=1 nenhuma conversa   ?equipe=1 modo equipe
//   #/marketing/funil  quadro do funil (?funil=off mostra desligado)
//   ?menu=a (b, c ou hoje)  versões do menu lateral em duas áreas, com a sidebar real
//   ?papel=dono#/marketing/chat/depuracao  tela de depuração (?erro-debug=1 simula falha da API)
export default defineConfig({
  root: at('./tests/chat-preview/'),
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: [
      // Só na prévia: reorganiza os itens do menu.
      { find: './sidebarSections', replacement: at('./tests/chat-preview/menuIdeas.ts') },
      { find: '@/api/chat', replacement: at('./tests/chat-preview/api.js') },
      { find: '@/api/funnel', replacement: at('./tests/chat-preview/api-funnel.js') },
      { find: '@/api/employees', replacement: at('./tests/chat-preview/api-employees.js') },
      { find: '@/api/patients', replacement: at('./tests/chat-preview/api-patients.js') },
      { find: '@/features/chat/chatRealtime', replacement: at('./tests/chat-preview/realtime.js') },
      { find: '@/stores/lia', replacement: at('./tests/chat-preview/lia.js') },
      { find: 'vue-toastification', replacement: at('./src/lib/sonnerToastification.js') },
      { find: '@', replacement: at('./src') },
    ],
  },
  server: { host: '127.0.0.1', port: 5190, strictPort: true, fs: { allow: [at('./')] } },
})
