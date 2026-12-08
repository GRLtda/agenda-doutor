import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  root: '.',
  plugins: [vue()],
  resolve: {
    alias: {
      '@/api/tutorials': fileURLToPath(
        new URL('./tests/tutorials-preview/api.js', import.meta.url),
      ),
      '@/stores/auth': fileURLToPath(new URL('./tests/tutorials-preview/auth.js', import.meta.url)),
      '@/stores/crm': fileURLToPath(new URL('./tests/tutorials-preview/crm.js', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { host: '127.0.0.1' },
})
