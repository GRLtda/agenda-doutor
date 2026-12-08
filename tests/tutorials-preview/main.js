import { createApp, h, ref } from 'vue'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import { createPinia } from 'pinia'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@/assets/css/global.css'
import '@/assets/css/tokens.css'
import '@/assets/css/motion.css'
import Sidebar from '@/components/layout/Sidebar.vue'
import AjudaView from '@/views/pages/ajuda/AjudaView.vue'
import AppButton from '@/components/global/AppButton.vue'
import './preview.css'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/ajuda', name: 'ajuda', component: AjudaView }],
})
const app = createApp({
  setup() {
    const collapsed = ref(false)
    return () =>
      h('div', { class: ['preview-shell', { collapsed: collapsed.value }] }, [
        h('div', { class: 'preview-sidebar' }, [h(Sidebar, { isCollapsed: collapsed.value })]),
        h('div', { class: 'preview-body' }, [
          h('header', { class: 'preview-topbar' }, [
            h(
              AppButton,
              { variant: 'ghost', size: 'sm', onClick: () => (collapsed.value = !collapsed.value) },
              () => (collapsed.value ? 'Abrir menu' : 'Recolher menu'),
            ),
            h('span', 'Área de demonstração'),
          ]),
          h('main', { class: 'preview-content' }, [h(RouterView)]),
        ]),
      ])
  },
})
app.use(createPinia())
app.use(router)
for (const name of [
  'phone-mask',
  'cpf-mask',
  'cnpj-mask',
  'cep-mask',
  'click-outside',
  'auto-animate',
])
  app.directive(name, {})
router
  .replace({ name: 'ajuda', query: Object.fromEntries(new URLSearchParams(location.search)) })
  .then(() => app.mount('#app'))
