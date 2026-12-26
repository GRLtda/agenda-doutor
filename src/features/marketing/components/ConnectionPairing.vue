<script setup>
// Conectar o número da clínica: ler o QR Code ou digitar um código no celular, com o passo a passo ao lado.
import { computed, ref } from 'vue'
import { useTimestamp } from '@vueuse/core'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useCrmStore } from '@/stores/crm'
import drawing from '@/assets/illustrations/whatsapp-connect-empty.svg?raw'

const props = defineProps({ pairing: Boolean, busy: Boolean }) // pairing: o WhatsApp já está esperando a leitura
const crm = useCrmStore()

const byPhone = ref(false)
const phone = ref('')
const country = ref('55')
const error = ref('')
const now = useTimestamp({ interval: 1000 })
const secondsLeft = computed(() => (crm.pairingExpiresAt ? Math.max(0, Math.ceil((crm.pairingExpiresAt - now.value) / 1000)) : 0))
const hasCode = computed(() => props.pairing && Boolean(crm.pairingCode) && secondsLeft.value > 0)
const view = computed(() => (hasCode.value ? 'code' : byPhone.value ? 'form' : props.pairing ? 'qr' : 'start'))

/** Número internacional sem "+", como a API espera; vazio quando não dá para usar. */
function fullNumber() {
  const [ddi, number] = [country.value, phone.value].map(value => String(value || '').replace(/\D/g, ''))
  return ddi && number.length >= 8 && `${ddi}${number}`.length >= 10 && `${ddi}${number}`.length <= 15 ? `${ddi}${number}` : ''
}
function askCode() {
  const number = fullNumber()
  error.value = number ? '' : 'Digite apenas o número do WhatsApp, como aparece no aplicativo, sem o código do país.'
  if (number) crm.requestPairingCode(number)
}
function usePhone() { byPhone.value = true; crm.clearPairing() }
function useQr() { byPhone.value = false; error.value = ''; crm.clearPairing() }
/** Quem recarregou a página não tem mais o número digitado: volta para o campo. */
function renewCode() { if (fullNumber()) askCode(); else usePhone() }

const steps = computed(() => [
  ['Abra o WhatsApp no celular da clínica', 'No Android, toque nos três pontos. No iPhone, abra Configurações.'],
  ['Toque em Aparelhos conectados', 'Depois em Conectar aparelho. O celular pode pedir a senha dele.'],
  ...(view.value === 'form' || view.value === 'code'
    ? [['Toque em “Vincular com o número de telefone”', 'Fica embaixo da câmera.'], ['Digite o código que aparece aqui', 'Ele vale pouco tempo. Se passar, gere outro.']]
    : [['Leia o QR Code desta tela', 'Espere a confirmação antes de sair daqui.']]),
])
</script>

<template>
  <PatientPanel class="connection-pairing" title="Conectar o número" flush>
    <div class="way" :class="`is-${view}`">
      <template v-if="view === 'code'">
        <h3>Digite este código no celular</h3>
        <p class="pairing-code" aria-label="Código de pareamento">{{ crm.formatPairingCode() }}</p>
        <p>Vale por mais {{ secondsLeft }}s.</p>
        <div class="buttons"><AppButton size="sm" variant="outline" :loading="crm.isLoading" @click="renewCode">Gerar novo código</AppButton><AppButton size="sm" variant="outline" :disabled="busy" @click="useQr">Usar QR Code</AppButton></div>
      </template>
      <div v-else-if="view === 'form'" class="phone-pairing-form">
        <PhoneInputWithDDI v-model="phone" v-model:country-code="country" label="Número do WhatsApp da clínica" :error="error" :disabled="busy" @update:model-value="error = ''" @update:country-code="error = ''" @keyup.enter="askCode" />
        <p>Escolha o país e digite o número como aparece no WhatsApp.</p>
        <div class="buttons"><AppButton size="sm" variant="primary" :loading="crm.isLoading" @click="askCode">Gerar código</AppButton><AppButton size="sm" variant="outline" :disabled="busy" @click="useQr">Usar QR Code</AppButton></div>
      </div>
      <template v-else-if="view === 'qr'">
        <div class="qr-frame"><img v-if="crm.qrCode && !crm.isLoadingQrImage" :src="crm.qrCode" alt="QR Code para conectar o WhatsApp da clínica" width="224" height="224" /><AppSkeleton v-else width="224px" height="224px" border-radius="8px" /></div>
        <h3>{{ crm.qrCode ? 'Leia com o celular da clínica' : 'Preparando o QR Code' }}</h3>
        <p>{{ crm.qrCode ? 'Se o código vencer, é só gerar outro.' : 'Ele aparece aqui em alguns segundos.' }}</p>
        <AppButton size="sm" variant="outline" :disabled="busy" @click="usePhone">Conectar sem câmera</AppButton>
      </template>
      <template v-else>
        <!-- eslint-disable-next-line vue/no-v-html -- desenho do próprio sistema -->
        <div class="drawing" aria-hidden="true" v-html="drawing" />
        <p>Leva menos de um minuto. Não pedimos senha nem código de SMS.</p>
        <div class="buttons"><AppButton size="sm" variant="primary" :loading="crm.isLoading" @click="crm.initiateOrResetConnection">Gerar QR Code</AppButton><AppButton size="sm" variant="outline" :disabled="busy" @click="usePhone">Usar o número do telefone</AppButton></div>
      </template>
    </div>
  </PatientPanel>
  <PatientPanel class="how" title="Como conectar" flush>
    <ol class="steps"><li v-for="[title, text] in steps" :key="title"><div><h3>{{ title }}</h3><p>{{ text }}</p></div></li></ol>
    <p class="help"><strong>Não conseguiu conectar?</strong> Confira a internet do celular e do computador e se o WhatsApp está atualizado. Depois gere outro código.</p>
  </PatientPanel>
</template>

<style scoped>
h3, p, ol { margin: 0; padding: 0; }
h3 { font-size: var(--ds-font-base); font-weight: 600; line-height: 1.4; }
p { font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.way { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); min-height: 360px; padding: var(--ds-space-6) var(--ds-space-4); text-align: center; box-sizing: border-box; }
.way > p { max-width: 340px; text-wrap: balance; }
.buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ds-space-2); margin-top: var(--ds-space-1); }
.drawing { width: 160px; }
.drawing :deep(svg) { display: block; width: 100%; height: auto; }
.qr-frame { padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--branco); }
.qr-frame img { display: block; max-width: 100%; height: auto; }
.pairing-code { padding: var(--ds-space-4) var(--ds-space-5); border-radius: 16px; background: var(--ds-surface-brand); font-size: 2.25rem; font-weight: 600; letter-spacing: .12em; line-height: 1.2; font-variant-numeric: tabular-nums; color: var(--azul-principal); }
.phone-pairing-form { display: grid; gap: var(--ds-space-3); width: min(340px, 100%); text-align: left; }
.phone-pairing-form .buttons { justify-content: flex-start; }
.steps { counter-reset: step; list-style: none; }
.steps li { counter-increment: step; display: flex; gap: var(--ds-space-3); padding: var(--ds-space-4); }
.steps li + li { border-top: 1px solid var(--ds-border); }
.steps li::before { content: counter(step); flex: none; width: 24px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--azul-principal); }
.steps p { margin-top: 2px; }
.help { margin-top: auto; padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); }
.help strong { font-weight: 600; color: var(--ds-text); }
@media (max-width: 768px) { .way { min-height: 0; } .buttons :deep(.app-button) { height: var(--ds-control-height-md); } }
@media (max-width: 400px) { .pairing-code { padding-inline: var(--ds-space-4); font-size: 1.75rem; } }
</style>
