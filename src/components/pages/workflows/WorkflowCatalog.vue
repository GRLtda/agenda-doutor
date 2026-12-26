<script setup>
// Começar uma automação por um modelo pronto: escolher o modelo, depois a mensagem. Documentação: docs/workflows.md
import { ref, computed, onMounted, onUnmounted, markRaw } from 'vue'
import { useRouter } from 'vue-router'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppButton from '@/components/global/AppButton.vue'
import MessageTemplateSelect from '@/components/global/MessageTemplateSelect.vue'
import { useWorkflowsStore } from '@/stores/workflows'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'
import workflowsApi from '@/api/workflows'
import WorkflowCatalogPreview from './WorkflowCatalogPreview.vue'
import WorkflowMessageVariableWarning from './WorkflowMessageVariableWarning.vue'
const emit = defineEmits(['close'])
const store = useWorkflowsStore(), templates = useCrmTemplatesStore(), router = useRouter()
const workflowCatalog = ref([]), catalogLoading = ref(true), catalogError = ref('')
const search = ref(''), selected = ref(null), templateId = ref(''), fieldError = ref(''), creating = ref(false), failure = ref('')
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
const filtered = computed(()=>workflowCatalog.value.filter(item=>normalize(`${item.name} ${item.description} ${item.category}`).includes(normalize(search.value))))
const options = computed(()=>templates.templates.map(item=>({value:item._id,label:item.name,icon:markRaw(stepIcon('chat'))})))
const variableSupport = ref(null)
const selectedTemplate = computed(() => templates.templates.find(item => item._id === templateId.value))
let disposed = false
async function loadCatalog() {
 catalogLoading.value=true;catalogError.value=''
 try {const response=await workflowsApi.getNodeTypes();const catalog=response.data?.data || response.data || {};workflowCatalog.value=catalog.templates || [];variableSupport.value=catalog.messageVariableSupport}
 catch {catalogError.value='Não foi possível carregar os modelos.'}
 finally {catalogLoading.value=false}
}
onMounted(()=>{loadCatalog();templates.fetchTemplates()})
onUnmounted(()=>{disposed=true})
function choose(item) { selected.value=item;fieldError.value='';failure.value='' }
async function create() {
  if (creating.value) return
  if (!templateId.value) {fieldError.value='Escolha a mensagem que será enviada.';return}
  creating.value=true;failure.value=''
  try { const workflow=await store.createFromCatalog(selected.value.id,templateId.value);if(!disposed){emit('close');router.push(`/workflows/${workflow._id}`)} }
  catch (error) {const detail=error.response?.data?.error;if(detail?.field==='templateId')fieldError.value=detail.message;else failure.value=detail?.message || 'Não foi possível criar a automação. Tente de novo.'}
  finally {creating.value=false}
}
</script>
<template>
  <StepDrawer size="xl" title="Modelos prontos" :subtitle="selected ? 'Escolha a mensagem e ajuste o resto depois.' : 'Escolha uma automação para começar.'" :hide-finish="!selected" finish-label="Usar modelo" :finish-icon="stepIcon('tick')" error-title="Não foi possível criar." :loading="creating" :finish-disabled="templates.isLoading" :error="failure" @finish="create" @close="emit('close')">
    <template v-if="selected" #footer-middle><StepDrawerAction :icon="stepIcon('back')" label="Outro modelo" :disabled="creating" @click="selected = null" /></template>

    <template v-if="!selected">
      <AppSearchInput v-model="search" placeholder="Buscar modelo" aria-label="Buscar modelo" />
      <div v-if="catalogLoading" class="grid" role="status" aria-label="Carregando modelos" aria-busy="true"><AppSkeleton v-for="n in 4" :key="n" height="280px" border-radius="16px" /></div>
      <div v-else-if="catalogError" class="state" role="alert"><p>{{ catalogError }}</p><AppButton size="sm" variant="outline" @click="loadCatalog"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="!filtered.length" class="state"><p>{{ search.trim() ? `Nada com “${search.trim()}”.` : 'Nenhum modelo pronto por enquanto.' }}</p></div>
      <div v-else class="grid">
        <button v-for="item in filtered" :key="item.id" type="button" class="model" @click="choose(item)">
          <span><strong>{{ item.name }}</strong><small>{{ item.category }}</small></span>
          <p>{{ item.description }}</p>
          <WorkflowCatalogPreview :steps="item.preview" />
        </button>
      </div>
    </template>

    <template v-else>
      <PatientPanel :title="selected.name" :hint="selected.category">
        <p class="about">{{ selected.description }}</p>
        <WorkflowCatalogPreview :steps="selected.preview" />
      </PatientPanel>
      <PatientPanel title="Qual mensagem enviar?">
        <div class="message">
          <MessageTemplateSelect v-model="templateId" label="Modelo de WhatsApp" :options="options" :error="fieldError" :required="true" :disabled="creating" @update:model-value="fieldError = ''" @create="emit('close')" />
          <WorkflowMessageVariableWarning :template="selectedTemplate" :events="selected?.eventType ? [selected.eventType] : []" :support="variableSupport" />
          <p v-if="templates.isLoading">Carregando mensagens…</p>
          <div v-else-if="templates.error" class="retry"><p>As mensagens não carregaram.</p><AppButton size="sm" variant="outline" @click="templates.fetchTemplates()">Tentar de novo</AppButton></div>
          <p v-else-if="!options.length">Crie um modelo em Marketing, Modelos, para usar esta automação.</p>
        </div>
      </PatientPanel>
      <p class="note">Ela nasce como rascunho. Ajuste os prazos, os procedimentos e a mensagem antes de publicar.</p>
    </template>
  </StepDrawer>
</template>

<style scoped>
p { margin: 0; line-height: 1.5; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ds-space-4); }
.model { display: flex; flex-direction: column; gap: var(--ds-space-2); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); font: inherit; font-size: var(--ds-font-base); color: var(--ds-text); text-align: left; cursor: pointer; transition: border-color var(--ds-duration-base) ease; }
.model:hover { border-color: var(--azul-principal); }
.model:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.model > span { display: grid; gap: 2px; }
.model strong { font-weight: 600; }
.model p { flex: 1; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
small, .note, .message p { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.about { margin-bottom: var(--ds-space-4); color: var(--ds-text-secondary); }
.message { display: grid; gap: var(--ds-space-3); }
.retry { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2); }
.state { display: grid; justify-items: center; gap: var(--ds-space-3); padding: var(--ds-space-12) var(--ds-space-4); text-align: center; color: var(--ds-text-muted); }
@media (max-width: 768px) { .grid { grid-template-columns: minmax(0, 1fr); } }
@media (prefers-reduced-motion: reduce) { .model { transition: none; } }
</style>
