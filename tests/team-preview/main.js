import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@/assets/css/global.css'
import { useAuthStore } from '@/stores/auth'
import { clickOutside } from '@/directives/click-outside'
import Preview from './Preview.vue'

const app = createApp(Preview)
const pinia = createPinia()
app.use(pinia)
app.directive('click-outside', clickOutside)

const params = new URLSearchParams(window.location.search)
const auth = useAuthStore()
auth.user = { _id: 'me', name: 'Você', role: params.get('papel') || 'owner', clinic: { plan: 'premium' } }
app.mount('#app')
