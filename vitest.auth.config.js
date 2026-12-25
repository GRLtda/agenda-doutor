import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'jsdom', include: ['tests/auth-resilience-*.spec.js', 'tests/auth-access-*.spec.js', 'tests/auth-router-*.spec.js'], clearMocks: true },
})
