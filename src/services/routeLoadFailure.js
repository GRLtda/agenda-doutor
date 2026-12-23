import { ref } from 'vue'

// Verdadeiro quando a tela pedida não baixou nem depois de recarregar. O App.vue mostra o aviso.
export const routeLoadFailed = ref(false)
