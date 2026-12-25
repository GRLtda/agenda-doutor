import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
const at = (p) => fileURLToPath(new URL(p, import.meta.url))
export default defineConfig({
  root: at('./tests/onboarding-preview/'),
  publicDir: at('./public'),
  plugins: [vue(), tailwindcss()],
  resolve: { alias: [
    { find: /^@\/stores\/auth$/, replacement: at('./tests/onboarding-preview/auth.js') },
    { find: /^@\/stores\/clinic$/, replacement: at('./tests/onboarding-preview/clinic.js') },
    { find: /^@\/api\/external$/, replacement: at('./tests/onboarding-preview/ext.js') },
    { find: /^@\/api\/subscriptions\/subscriptions.service$/, replacement: at('./tests/onboarding-preview/sub.js') },
    { find: /^@\/api\/employees$/, replacement: at('./tests/onboarding-preview/employees.js') },
    { find: '@', replacement: at('./src') },
  ] },
  server: { host: '127.0.0.1', port: 5190, strictPort: true, fs: { allow: [at('./')] } },
})
