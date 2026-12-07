<script setup>
import { computed, ref, onMounted, watch } from 'vue';
import { useAnamnesisStore } from '@/stores/anamnesis';
import { useCrmStore } from '@/stores/crm';
import { useToast } from 'vue-toastification';
import StyledSelect from '@/components/global/StyledSelect.vue';
import FormInput from '@/components/global/FormInput.vue';
import LottieAnimation from '@/components/global/LottieAnimation.vue';
import StepDrawer from '@/components/global/StepDrawer.vue';
import { CheckCircle2, Copy, Link2 } from 'lucide-vue-next';

const props = defineProps({
  patientId: { type: String, required: true },
});
const emit = defineEmits(['close', 'saved']);

const anamnesisStore = useAnamnesisStore();
const crmStore = useCrmStore();
const toast = useToast();

const templates = ref([]);
const selectedTemplateId = ref(null);
const templateError = ref('');
watch(selectedTemplateId, () => { templateError.value = ''; });
const generatedLink = ref(null);
const notificationSent = ref(null);
const copied = ref(false);
const submitError = ref('');
const isLoading = ref(false);
const sendNotification = ref(true); // <-- NOVO ESTADO
const whatsappUnavailableMessage = 'Não está ativo o WhatsApp.';
const canSendWhatsappNotification = computed(() => crmStore.status === 'connected');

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
    crmStore.getInitialStatus({ showToast: false }),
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
    tokenTtlDays: 7, // Definido no README
    sendNotification: canSendWhatsappNotification.value && sendNotification.value
  }
  // Atualiza a chamada para enviar o payload completo
  const { success, data } = await anamnesisStore.assignAnamnesis(props.patientId, payload);
  // <-- FIM DA MUDANÇA

  if (success) {
    const token = data.patientAccessToken;
    generatedLink.value = `${window.location.origin}/anamnese/${token}`;
    notificationSent.value = data.notificationSent;
    emit('saved', data)

  } else {
    submitError.value = 'O link da anamnese não foi criado porque a conexão caiu. Confira sua internet e tente de novo.';
  }
  isLoading.value = false;
}

function copyLink() {
  if (!generatedLink.value) return;
  const link = generatedLink.value;

  if (navigator.clipboard) {
    navigator.clipboard.writeText(link).then(() => {
      markLinkAsCopied();
      toast.info('Link copiado para a área de transferência!');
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
      toast.info('Link copiado para a área de transferência!');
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
    :subtitle="generatedLink ? 'O link de resposta foi criado e já está vinculado ao paciente.' : 'Selecione o modelo e escolha como o paciente será avisado.'"
    :cancel-label="generatedLink ? 'Fechar' : 'Cancelar'"
    :finish-label="generatedLink ? (copied ? 'Copiado' : 'Copiar link') : 'Gerar link'"
    :finish-icon="generatedLink ? (copied ? CheckCircle2 : Copy) : Link2"
    error-title="Não foi possível gerar o link."
    retry-label="Tentar gerar de novo"
    :loading="isLoading"
    :error="submitError"
    @finish="generatedLink ? copyLink() : handleGenerateLink()"
    @close="$emit('close')"
  >

    <div class="drawer-body-content">
      <Transition name="confirm-fade" mode="out-in">
        <div v-if="!generatedLink" class="assign-step">
          <StyledSelect v-model="selectedTemplateId" :options="templates" label="Modelo de anamnese" :error="templateError" />

          <FormInput
            type="checkbox"
            v-model="sendNotification"
            label="Enviar notificação via WhatsApp"
            :disabled="!canSendWhatsappNotification"
            :disabled-help="!canSendWhatsappNotification ? whatsappUnavailableMessage : ''"
          />
        </div>
        <div v-else class="confirmation-step">
          <div class="success-visual" aria-hidden="true">
            <LottieAnimation
              class="success-lottie"
              name="check.json"
              aria-label="Anamnese anexada com sucesso"
            />
          </div>

          <div class="confirmation-copy">
            <span class="eyebrow">Tudo pronto</span>
            <h3>Link gerado com sucesso</h3>
            <p>Você pode copiar o link agora ou concluir e acessá-lo depois na aba de anamneses.</p>
          </div>

          <div class="link-card">
            <span class="form-label">Link público</span>
            <div class="link-wrapper">
              <FormInput class="link-input" :model-value="generatedLink" :input-attrs="{ readonly: true, 'aria-label': 'Link público da anamnese' }" />
              <AppButton size="lg" :variant="copied ? 'secondary' : 'outline'" :title="copied ? 'Copiado' : 'Copiar link'" @click="copyLink">
                <CheckCircle2 v-if="copied" :size="16" />
                <Copy v-else :size="16" />
                {{ copied ? 'Copiado' : 'Copiar' }}
              </AppButton>
            </div>
            <p class="info">
              {{ copied ? 'Link copiado para a área de transferência.' : 'Compartilhe este link somente com o paciente.' }}
            </p>
          </div>
        </div>
      </Transition>
    </div>

  </StepDrawer>
</template>

<style scoped>

h2 { font-size: 1.25rem; font-weight: 600; color: var(--ds-slate-900); margin: 0; }

.form-label { display: block; margin-bottom: 0.5rem; font-weight: 500; font-size: 0.875rem; }
.link-wrapper { display: flex; align-items: flex-start; gap: 0.5rem; }
.link-input { flex: 1; min-width: 0; }
.info { font-size: 0.875rem; color: var(--cinza-texto); margin-top: 0.5rem; }

.drawer-body-content,
.assign-step,
.confirmation-step {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.confirmation-copy h3 {
  color: var(--ds-slate-900);
  font-size: 1rem;
  font-weight: 700;
  margin: 0 0 0.25rem;
}

.confirmation-copy p {
  color: var(--cinza-texto);
  font-size: 0.875rem;
  line-height: 1.45;
  margin: 0;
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

@keyframes success-header-on {
  0% {
    filter: saturate(0.75);
    opacity: 0.72;
  }
  55% {
    filter: saturate(1.18);
    opacity: 1;
  }
  100% {
    filter: saturate(1);
    opacity: 1;
  }
}

@keyframes success-wave {
  0% {
    opacity: 0;
    transform: translateX(-65%) rotate(-8deg);
  }
  18% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateX(62%) rotate(-8deg);
  }
}

@keyframes success-ripple {
  0% {
    opacity: 0;
    transform: scale(0.45);
  }
  35% {
    opacity: 1;
  }
  100% {
    opacity: 0.25;
    transform: scale(1.42);
  }
}

.confirmation-step {
  align-items: stretch;
}

.success-visual {
  align-items: center;
  display: flex;
  justify-content: center;
  min-height: 154px;
}

.success-lottie {
  height: 154px;
  width: 154px;
}

.confirmation-copy {
  text-align: center;
}

.eyebrow {
  color: var(--ds-emerald-600);
  display: block;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0;
  margin-bottom: 0.35rem;
  text-transform: uppercase;
}

.link-card {
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  padding: 1rem;
}

.copy-button:hover {
  color: var(--azul-principal);
}

@media (max-width: 520px) {

  .success-lottie {
    height: 136px;
    width: 136px;
  }
}
</style>
