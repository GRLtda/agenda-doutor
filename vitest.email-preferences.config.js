import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Preferências de e-mail da conta (aba "E-mails" do perfil).
// Documentação: docs/preferencias-email.md
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/email-preferences-*.spec.js'], clearMocks: true },
})
