import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// Sidebar principal (submenu flutuante com a barra recolhida).
// Documentação: docs/Design System/componentes.md#sidebar
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'vue-toastification': fileURLToPath(new URL('./src/lib/sonnerToastification.js', import.meta.url)),
    },
  },
  test: { environment: 'jsdom', include: ['tests/sidebar*.spec.js'], clearMocks: true },
})
