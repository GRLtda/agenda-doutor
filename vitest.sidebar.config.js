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
    },
  },
  test: { environment: 'jsdom', include: ['tests/sidebar*.spec.js', 'tests/mobile-tab-bar.spec.js', 'tests/pwa-status-bar.spec.js', 'tests/app-zoom.spec.js'], clearMocks: true },
})
