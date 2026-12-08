import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Membros da Equipe (lista, convites pendentes, cancelamento e cargos).
// Documentação: docs/equipe.md
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/team-*.spec.js'], clearMocks: true },
})
