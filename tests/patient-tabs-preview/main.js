import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@/assets/css/global.css'
import { clickOutside } from '@/directives/click-outside'
import { phoneMask } from '@/directives/phone-mask'
import { cpfMask } from '@/directives/cpf-mask'
import { cnpjMask } from '@/directives/cnpj-mask'
import { cepMask } from '@/directives/cep-mask'
import Preview from './Preview.vue'

const app = createApp(Preview)
app.use(createPinia())
app.directive('click-outside', clickOutside)
app.directive('phone-mask', phoneMask)
app.directive('cpf-mask', cpfMask)
app.directive('cnpj-mask', cnpjMask)
app.directive('cep-mask', cepMask)
app.mount('#app')
