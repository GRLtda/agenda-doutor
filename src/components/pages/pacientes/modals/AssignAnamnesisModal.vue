<script setup>
import { computed, ref, onMounted, watch } from 'vue';
import { useAnamnesisStore } from '@/stores/anamnesis';
import { apiMessage } from '@/utils/apiError';
import { useCrmStore } from '@/stores/crm';
import { usePermissions } from '@/composables/usePermissions';
import { useToast } from '@/lib/toast';
import ChoiceList from '@/components/global/ChoiceList.vue';
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue';
import SummaryRows from '@/components/global/SummaryRows.vue';
import SwitchRow from '@/components/global/SwitchRow.vue';
import StepLinkCard from '@/components/global/StepLinkCard.vue';
import StepSuccess from '@/components/global/StepSuccess.vue';
import StepDrawer from '@/components/global/StepDrawer.vue';
import { stepIcon } from '@/components/global/stepIcon';

const props = defineProps({
  patientId: { type: String, required: true },
  patientName: { type: String, default: '' }, // quem abre de fora da ficha diz para quem é
});
const emit = defineEmits(['close', 'saved']);

const anamnesisStore = useAnamnesisStore();
const crmStore = useCrmStore();
const { can } = usePermissions();
const toast = useToast();

const templates = ref([]);
const selectedTemplateId = ref(null);
const templateError = ref('');
watch(selectedTemplateId, () => { templateError.value = ''; });
const generatedLink = ref(null);
const copied = ref(false);
const submitError = ref('');
// Validade do link enviado ao paciente (dias). Depois disso o link deixa de abrir.
const LINK_VALIDITY_DAYS = 7;
const expiresAt = ref(null);
const expiresLabel = computed(() => {
  const d = expiresAt.value ? new Date(expiresAt.value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
});
const isLoading = ref(false);
const sendNotification = ref(true);
const canSendWhatsappNotification = computed(() => can('marketing.enviar') && crmStore.status === 'connected');

watch(canSendWhatsappNotification, (canSend) => {
  if (!canSend) {
    sendNotification.value = false;
  }
});

function markLinkAsCopied() {
  copied.value = true;
  window.setTimeout(() => {
    copied.value = false;
  }, 1800);
}

async function loadTemplates() {
  await anamnesisStore.fetchTemplates();
  templates.value = anamnesisStore.templates.map(t => ({ value: t._id, label: t.name }));
}
const listFailure = computed(() => (anamnesisStore.templatesFailed ? 'Os modelos não carregaram. Confira a internet e tente de novo.' : ''));
const summary = computed(() => [
  { key: 'paciente', label: 'Paciente', value: props.patientName },
  { key: 'modelo', label: 'Modelo', value: templates.value.find(({ value }) => value === selectedTemplateId.value)?.label || 'Escolha na lista' },
  { key: 'aviso', label: 'Como recebe', value: sendNotification.value ? 'Mensagem no WhatsApp com o link' : 'Você copia o link e envia' },
  { key: 'prazo', label: 'Prazo', value: `${LINK_VALIDITY_DAYS} dias para responder` },
]);

onMounted(async () => {
  await Promise.all([
    loadTemplates(),
    can('marketing.enviar') ? crmStore.getInitialStatus({ showToast: false }) : Promise.resolve(),
  ]);
  if (!canSendWhatsappNotification.value) {
    sendNotification.value = false;
  }
});

async function handleGenerateLink() {
  if (!selectedTemplateId.value) {
    templateError.value = 'Escolha o modelo de anamnese que o paciente vai responder.';
    return;
  }
  submitError.value = '';
  isLoading.value = true;

  const payload = {
    templateId: selectedTemplateId.value,
    mode: 'Paciente', // Obrigatório para notificação
    tokenTtlDays: LINK_VALIDITY_DAYS,
    sendNotification: canSendWhatsappNotification.value && sendNotification.value
  }
  const { success, data, error } = await anamnesisStore.assignAnamnesis(props.patientId, payload);

  if (success) {
    const token = data.patientAccessToken;
    generatedLink.value = `${window.location.origin}/anamnese/${token}`;
    expiresAt.value = data.patientAccessTokenExpires;
    emit('saved', data)

  } else {
    submitError.value = apiMessage(error, 'O link da anamnese não foi criado porque a conexão caiu. Confira sua internet e tente de novo.');
  }
  isLoading.value = false;
}

function copyLink() {
  if (!generatedLink.value) return;
  const link = generatedLink.value;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(link).then(() => {
      markLinkAsCopied();
    });
  } else {
    const textArea = document.createElement('textarea');
    textArea.value = link;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      markLinkAsCopied();
    } catch (err) {
      toast.error('Não foi possível copiar o link.');
    }
    document.body.removeChild(textArea);
  }
}

</script>

<template>
  <StepDrawer
    size="md"
    :title="generatedLink ? 'Anamnese anexada' : 'Aplicar anamnese'"
    :subtitle="generatedLink ? 'O link de resposta foi criado e já está vinculado ao paciente.' : patientName ? `Para ${patientName}. Escolha o modelo e como avisar.` : 'Selecione o modelo e escolha como o paciente será avisado.'"
    :cancel-label="generatedLink ? 'Fechar' : 'Cancelar'"
    :finish-label="generatedLink ? (copied ? 'Copiado' : 'Copiar link') : 'Gerar link'"
    :finish-icon="stepIcon(!generatedLink ? 'link' : copied ? 'tick' : 'copy')"
    error-title="Não foi possível gerar o link."
    retry-label="Tentar gerar de novo"
    :loading="isLoading"
    :success="!!generatedLink"
    :error="submitError"
    @finish="generatedLink ? copyLink() : handleGenerateLink()"
    @close="$emit('close')"
  >

    <template v-if="!generatedLink">
      <PatientPanel title="Modelo" flush>
        <ChoiceList
          v-model="selectedTemplateId"
          :options="templates"
          label="Modelo de anamnese"
          placeholder="Buscar modelo"
          :loading="anamnesisStore.isFetchingTemplates"
          :failure="listFailure"
          empty="Nenhum modelo de anamnese ainda. Crie o primeiro em Configurações."
          :error="templateError"
          @retry="loadTemplates"
        />
      </PatientPanel>

      <PatientPanel title="Envio" flush>
        <SwitchRow
          v-if="can('marketing.enviar')"
          v-model="sendNotification"
          label="Avisar pelo WhatsApp"
          :detail="canSendWhatsappNotification ? 'O paciente recebe o link assim que você gerar.' : 'O WhatsApp da clínica não está conectado.'"
          :disabled="!canSendWhatsappNotification"
        />
        <SummaryRows class="summary" :rows="summary" />
      </PatientPanel>
    </template>

    <template v-else>
      <StepSuccess
        title="Link gerado"
        text="Copie agora ou depois, na aba de anamneses da ficha."
        label="Anamnese anexada com sucesso"
      />
      <StepLinkCard
        label="Link da anamnese"
        input-label="Link público da anamnese"
        :link="generatedLink"
        :copied="copied"
        :hint="expiresLabel ? `Vale até ${expiresLabel}. Compartilhe só com o paciente.` : 'Vale por 7 dias. Compartilhe só com o paciente.'"
        @copy="copyLink"
      />
    </template>
  </StepDrawer>
</template>

<style scoped>
.switch-row + .summary { border-top: 1px solid var(--ds-border); }
</style>
