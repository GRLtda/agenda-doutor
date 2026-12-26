<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { AlertTriangle, Pause, Square, Clock3, Check } from 'lucide-vue-next'
import BottomSheet from '@/components/global/BottomSheet.vue'
import AppButton from '@/components/global/AppButton.vue'
import api from '@/api/workflows'
const props = defineProps({ action: { type: String, required: true }, ids: { type: Array, required: true }, workflowName: { type: String, default: 'esta automação' } })
const emit = defineEmits(['close', 'complete'])
const mode = ref('new_only'), busy = ref(false), error = ref(''), remaining = ref(0), sheet = ref(null)
let deadline = 0, timer, opener
const destructive = computed(() => props.action === 'cancel_runs' || props.action === 'archive' || (props.action === 'deactivate' && mode.value === 'cancel_all'))
const isMany = computed(() => props.ids.length > 1)
const noun = computed(() => (isMany.value ? 'as automações' : 'a automação'))
const title = computed(() => ({ cancel_runs: 'Parar o que está andando?', deactivate: `Desligar ${noun.value}?`, archive: `Excluir ${noun.value}?`, activate: `Ligar ${noun.value}?` })[props.action])
const confirmLabel = computed(() => ({ cancel_runs: 'Parar tudo', deactivate: mode.value === 'new_only' ? 'Desligar' : 'Parar tudo e desligar', archive: 'Excluir', activate: 'Ligar' })[props.action])
function resetDelay() {
  clearInterval(timer); deadline = Date.now() + (destructive.value ? 3000 : 0)
  const tick = () => { remaining.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) }
  tick(); if (destructive.value) timer = setInterval(tick, 100)
}
watch([() => props.action, mode], resetDelay, { immediate: true })
function close() { if (!busy.value) emit('close') }
async function submit() {
  if (busy.value || Date.now() < deadline) return
  busy.value = true; error.value = ''
  try {
    if (props.action === 'cancel_runs') {
      const { data } = await api.cancelDefinitionRuns(props.ids[0]); emit('complete', { action: props.action, canceledCount: data.data.canceledCount })
    } else {
      const { data } = await api.bulkAction([...props.ids], props.action, props.action === 'deactivate' ? { deactivationMode: mode.value } : {})
      emit('complete', { action: props.action, mode: mode.value, results: data.data.results || [] })
    }
  } catch { error.value = 'Não deu certo. Tente de novo.' }
  finally { busy.value = false }
}
function trapFocus(event) {
  const panel = sheet.value?.$el?.querySelector('.bottom-sheet-panel')
  if (event.key !== 'Tab' || !panel?.contains(event.target)) return
  const controls = [...panel.querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(el => el.getClientRects().length)
  if (event.shiftKey && event.target === controls[0]) { event.preventDefault(); controls.at(-1)?.focus() }
  else if (!event.shiftKey && event.target === controls.at(-1)) { event.preventDefault(); controls[0]?.focus() }
}
onMounted(() => { opener = document.activeElement; document.addEventListener('keydown', trapFocus); nextTick(() => sheet.value?.$el?.querySelector('button')?.focus()) })
onUnmounted(() => { clearInterval(timer); document.removeEventListener('keydown', trapFocus); opener?.focus?.() })
</script>
<template>
  <Teleport to="body"><BottomSheet ref="sheet" :title="title" :show-close="!busy" class="workflow-action-sheet" :class="{ busy }" role="dialog" aria-modal="true" :aria-label="title" @close="close">
    <div class="action-context"><span class="action-icon"><Pause v-if="action === 'deactivate'" :size="22" /><AlertTriangle v-else :size="22" /></span><div><strong>{{ isMany ? `${ids.length} automações selecionadas` : workflowName }}</strong><p v-if="action === 'cancel_runs'">Para todas as execuções em andamento desta automação, mesmo as que não aparecem no filtro. Se ela estiver ligada, continua ligada e pode começar de novo.</p><p v-else-if="action === 'deactivate'">Escolha o que acontece com o que já está andando.</p><p v-else-if="action === 'archive'">{{ isMany ? 'Elas saem' : 'Ela sai' }} da lista e o que está andando para.</p><p v-else>{{ isMany ? 'Elas passam' : 'Ela passa' }} a funcionar sozinha{{ isMany ? 's' : '' }}. Rascunho que nunca foi publicado é publicado agora.</p></div></div>
    <div v-if="action === 'deactivate'" class="mode-options" role="radiogroup" aria-label="Como desligar">
      <button type="button" role="radio" :aria-checked="mode === 'new_only'" :disabled="busy" :class="{ selected: mode === 'new_only' }" @click="mode = 'new_only'"><Pause :size="19" /><span><strong>Só não começar de novo</strong><small>O que já está andando continua até o fim.</small></span><Check v-if="mode === 'new_only'" :size="18" /></button>
      <button type="button" role="radio" :aria-checked="mode === 'cancel_all'" :disabled="busy" :class="{ selected: mode === 'cancel_all' }" @click="mode = 'cancel_all'"><Square :size="18" /><span><strong>Parar tudo agora</strong><small>O que já está andando também para.</small></span><Check v-if="mode === 'cancel_all'" :size="18" /></button>
    </div>
    <p v-if="destructive" class="action-warning">O que já foi enviado continua enviado.</p>
    <p v-if="remaining" class="countdown" aria-live="polite"><Clock3 :size="14" />Leia com calma. Dá para continuar em {{ remaining }}s.</p>
    <p v-if="error" class="action-error" role="alert">{{ error }}</p>
    <template #footer><div class="action-footer"><AppButton variant="outline" :disabled="busy" @click="close">Voltar</AppButton><AppButton :variant="destructive ? 'dangerous' : 'primary'" :disabled="busy || remaining > 0" :loading="busy" @click="submit">{{ confirmLabel }}<template v-if="remaining"> ({{ remaining }}s)</template></AppButton></div></template>
  </BottomSheet></Teleport>
</template>
<style scoped>
.action-context{display:flex;align-items:flex-start;gap:12px}.action-icon{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:42px;height:42px;border-radius:12px;background:var(--ds-orange-50);color:var(--ds-amber-600)}.action-context strong{font-size:.875rem;font-weight:600;color:var(--ds-slate-900)}.action-context p,.action-warning{font-size:.8125rem;color:var(--ds-slate-500);line-height:1.6;margin:6px 0 0}.mode-options{display:grid;gap:10px;margin-top:18px}.mode-options button{display:flex;align-items:flex-start;gap:10px;text-align:left;padding:14px;border:1px solid var(--ds-slate-200);border-radius:10px;background:var(--branco);color:var(--ds-slate-500);cursor:pointer}.mode-options button>span{flex:1}.mode-options strong{display:block;color:var(--ds-slate-700);font-size:.8125rem;font-weight:600}.mode-options small{display:block;margin-top:4px;font-size:.75rem;line-height:1.5}.mode-options button.selected{background:var(--ds-brand-75);border-color:var(--ds-blue-300);color:var(--azul-principal)}.mode-options button:disabled{cursor:wait}.action-warning{padding:10px 12px;background:var(--ds-amber-50);border:1px solid var(--ds-amber-200);border-radius:8px;color:var(--ds-amber-800);margin-top:16px}.countdown{display:flex;align-items:center;gap:6px;color:var(--ds-slate-500);font-size:.75rem;margin:14px 0 0}.action-error{color:var(--ds-red-700);font-size:.8125rem;margin:12px 0 0}.action-footer{display:flex;justify-content:space-between;gap:12px}.workflow-action-sheet.busy :deep(.handle-bar-container){pointer-events:none}@media(max-width:600px){.action-footer{flex-direction:column-reverse}.action-footer .app-button{width:100%}}
</style>
