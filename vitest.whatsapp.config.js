import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    include: ['tests/crm-api-v2.spec.js', 'tests/crm-automatic-messages.spec.js', 'tests/crm-message-logs.spec.js', 'tests/crm-templates-tab.spec.js', 'tests/whatsapp-connection.spec.js', 'tests/whatsapp-status.spec.js', 'tests/whatsapp-template-actions.spec.js'],
    clearMocks: true,
  },
})
