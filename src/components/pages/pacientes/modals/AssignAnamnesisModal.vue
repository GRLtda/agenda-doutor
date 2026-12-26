<script setup>
import { computed, ref, onMounted, watch } from 'vue';
import { useAnamnesisStore } from '@/stores/anamnesis';
import { apiMessage } from '@/utils/apiError';
import { useCrmStore } from '@/stores/crm';
import { usePermissions } from '@/composables/usePermissions';
import { useToast } from '@/lib/toast';
import StyledSelect from '@/components/global/StyledSelect.vue';
import FormInput from '@/components/global/FormInput.vue';
import StepLinkCard from '@/components/global/StepLinkCard.vue';
import StepSuccess from '@/components/global/StepSuccess.vue';
import StepDrawer from '@/components/global/StepDrawer.vue';
import FormAlert from '@/components/global/FormAlert.vue';
import { CheckCircle2, Clock, Copy, Link2 } from 'lucide-vue-next';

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
const notificationSent = ref(null);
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
const sendNotification = ref(true); // <-- NOVO ESTADO
const whatsappUnavailableMessage = 'Não está ativo o WhatsApp.';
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

onMounted(async () => {
  await Promise.all([
    anamnesisStore.fetchTemplates(),
    can('marketing.enviar') ? crmStore.getInitialStatus({ showToast: false }) : Promise.resolve(),
  ]);
  if (!canSendWhatsappNotification.value) {
    sendNotification.value = false;
  }
  templates.value = anamnesisStore.templates.map(t => ({ value: t._id, label: t.name }));
});

async function handleGenerateLink() {
  if (!selectedTemplateId.value) {
    templateError.value = 'Escolha o modelo de anamnese que o paciente vai responder.';
    return;
  }
  submitError.value = '';
  isLoading.value = true;

  // <-- INÍCIO DA MUDANÇA
  const payload = {
    templateId: selectedTemplateId.value,
    mode: 'Paciente', // Obrigatório para notificação
    tokenTtlDays: LINK_VALIDITY_DAYS,
    sendNotification: canSendWhatsappNotification.value && sendNotification.value
  }
  // Atualiza a chamada para enviar o payload completo
  const { success, data, error } = await anamnesisStore.assignAnamnesis(props.patientId, payload);
  // <-- FIM DA MUDANÇA

  if (success) {
    const token = data.patientAccessToken;
    generatedLink.value = `${window.location.origin}/anamnese/${token}`;
    notificationSent.value = data.notificationSent;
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
    :finish-icon="generatedLink ? (copied ? CheckCircle2 : Copy) : Link2"
    error-title="Não foi possível gerar o link."
    retry-label="Tentar gerar de novo"
    :loading="isLoading"
    :success="!!generatedLink"
    :error="submitError"
    @finish="generatedLink ? copyLink() : handleGenerateLink()"
    @close="$emit('close')"
  >

    <div class="drawer-body-content">
      <Transition name="confirm-fade" mode="out-in">
        <div v-if="!generatedLink" class="assign-step">
          <StyledSelect v-model="selectedTemplateId" :options="templates" label="Modelo de anamnese" :error="templateError" />

          <FormInput
            v-if="can('marketing.enviar')"
            type="checkbox"
            v-model="sendNotification"
            label="Enviar notificação via WhatsApp"
            :disabled="!canSendWhatsappNotification"
            :disabled-help="!canSendWhatsappNotification ? whatsappUnavailableMessage : ''"
          />

          <FormAlert variant="warning" :icon="Clock" title="O link vale por 7 dias">
            O paciente precisa responder em até 7 dias depois do envio. Depois disso o link expira e será preciso gerar outro.
          </FormAlert>
        </div>
        <div v-else class="confirmation-step">
          <StepSuccess
            title="Link gerado com sucesso"
            text="Você pode copiar o link agora ou concluir e acessá-lo depois na aba de anamneses."
            label="Anamnese anexada com sucesso"
          />

          <FormAlert variant="warning" :icon="Clock" title="O link vale por 7 dias">
            <template v-if="expiresLabel">Ele expira em {{ expiresLabel }}.</template>
            <template v-else>Depois desse prazo o paciente precisará de um novo link.</template>
          </FormAlert>

          <StepLinkCard
            label="Link público"
            input-label="Link público da anamnese"
            :link="generatedLink"
            :copied="copied"
            hint="Compartilhe este link somente com o paciente."
            @copy="copyLink"
          />
        </div>
      </Transition>
    </div>

  </StepDrawer>
</template>

<style scoped>
.drawer-body-content,
.assign-step,
.confirmation-step {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.confirm-fade-enter-active,
.confirm-fade-leave-active {
  transition:
    opacity 0.48s ease,
    transform 0.48s ease;
}

.confirm-fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.confirm-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
