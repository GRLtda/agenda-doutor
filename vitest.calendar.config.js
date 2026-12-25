import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'jsdom', include: ['tests/calendar-cell-click.spec.js', 'tests/appointments-api-v2.spec.js', 'tests/appointment-return.spec.js', 'tests/calendar-return-date.spec.js', 'tests/calendar-shared-request.spec.js'], clearMocks: true },
})
