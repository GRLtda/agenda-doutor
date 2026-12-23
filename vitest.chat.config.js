import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Chat do WhatsApp (formatos, store, tempo real e componentes).
// Documentação: docs/chat-whatsapp.md
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/chat-*.spec.js'], clearMocks: true },
})
