import { createApp } from 'vue'
import { createPinia } from 'pinia'
import * as Sentry from '@sentry/vue'
import { useAuthStore } from './stores/auth'
import { clickOutside } from './directives/click-outside'
import { phoneMask } from './directives/phone-mask'
import { cpfMask } from './directives/cpf-mask'
import { cnpjMask } from './directives/cnpj-mask'
import { cepMask } from './directives/cep-mask'
import { vCan } from './directives/can'
import { autoAnimatePlugin } from '@formkit/auto-animate/vue'
import App from './App.vue'
import router from './router'
import { initClarity } from './services/clarity'
import { beforeSend, isMonitoredHost } from './services/sentryPolicy'
import { registerServiceWorker } from './services/serviceWorker'
import { lockAppZoom } from './services/appZoom'

// Estilos
import './assets/css/normalize.css'
import './assets/css/global.css'

lockAppZoom()
const app = createApp(App)
initClarity()

if (!import.meta.env.DEV && !['dev', 'development', 'test'].includes(import.meta.env.MODE) && isMonitoredHost(window.location.hostname)) {
  Sentry.init({
    app,
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    // Sem isto, um erro num campo envia o que foi digitado nele, inclusive a senha.
    attachProps: false,
    beforeSend,
    integrations: [
      Sentry.browserTracingIntegration({ router }),
      // Dado de saúde nunca sai na gravação: sem textos, sem imagens e sem corpo das requisições
      // (não use networkDetailAllowUrls). Ver docs/observabilidade.md.
      Sentry.replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true }),
    ],
    tracesSampleRate: 1.0,
    // Grava só quando há erro, nunca a sessão inteira.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
  })
}

// --- DIRETIVAS ---
app.directive('click-outside', clickOutside)
app.directive('phone-mask', phoneMask)
app.directive('cpf-mask', cpfMask)
app.directive('cnpj-mask', cnpjMask)
app.directive('cep-mask', cepMask)
// Remove do DOM o que o membro não pode (docs/permissoes.md).
app.directive('can', vCan)

app.use(autoAnimatePlugin)
app.use(createPinia())

const authStore = useAuthStore()
authStore.checkAuth()

app.use(router)
app.mount('#app')
registerServiceWorker()
