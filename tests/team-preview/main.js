import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@/assets/css/global.css'
import { useAuthStore } from '@/stores/auth'
import { ALL_PERMISSION_KEYS } from '@/permissions/catalog'
import { usePermissionsStore } from '@/stores/permissions'
import { clickOutside } from '@/directives/click-outside'
import Preview from './Preview.vue'

const app = createApp(Preview)
const pinia = createPinia()
app.use(pinia)
app.directive('click-outside', clickOutside)

const params = new URLSearchParams(window.location.search)
const auth = useAuthStore()
auth.user = { _id: 'me', name: 'Você', role: params.get('papel') || 'owner', clinic: { plan: params.get('plano') || 'premium' } }
const isOwner = auth.user.role === 'owner'
const granted = isOwner ? [...ALL_PERMISSION_KEYS] : ['equipe.view']
usePermissionsStore().applyFromServer({ permissionsVersion: 'previa', permissions: granted, permissionScopes: Object.fromEntries(granted.map((key) => [key, 'all'])), isOwner })
app.mount('#app')
