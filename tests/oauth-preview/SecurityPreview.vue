<script setup>
import { ref, computed } from 'vue'
/** Prévia da aba Segurança (peças reais, dados fictícios). Abrir em /security.html; ?estado=pendente mostra o estado incompleto. */
import { Smartphone, Fingerprint, KeyRound, Laptop, Cloud, Trash2, Pencil, Plus, ShieldCheck, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import FormAlert from '@/components/global/FormAlert.vue'
import SecurityCard from '@/components/profile/SecurityCard.vue'
import SecurityRow from '@/components/profile/SecurityRow.vue'
import SecurityOverview from '@/components/profile/SecurityOverview.vue'
import SecurityActionBlock from '@/components/profile/SecurityActionBlock.vue'
import StepUpPanel from '@/components/profile/StepUpPanel.vue'
import SecurityModal from '@/components/global/SecurityModal.vue'
import { ShieldAlert, X } from 'lucide-vue-next'

const estado = new URLSearchParams(location.search).get('estado')
const pending = estado === 'pendente'
const manage = estado === 'gerenciar'
const view = ref(new URLSearchParams(location.search).get('tela') || 'devices')
const COPY = {
  devices: ['Gerenciar verificação em duas etapas', 'Veja os dispositivos confiáveis e escolha uma ação nos botões abaixo.'],
  regenerate: ['Gerar novos códigos de recuperação', 'Leia o que acontece antes de gerar.'],
  disable: ['Desativar a verificação em duas etapas', 'Leia os riscos antes de continuar.'],
}
const copy = computed(() => COPY[view.value])
</script>

<template>
  <main class="sp-page">
    <SecurityModal v-if="manage" open flow="twofactor" :title="copy[0]" :subtitle="copy[1]" :back-label="view === 'devices' ? 'Fechar' : 'Voltar'" hide-next @back="view = 'devices'">
      <template v-if="view === 'devices'" #footer-middle>
        <span class="sp-foot-actions">
          <AppButton size="lg" @click="view = 'regenerate'"><RefreshCw :size="16" /><span class="tfm-long">Gerar novos códigos</span><span class="tfm-short">Novos códigos</span></AppButton>
          <AppButton size="lg" variant="dangerous" @click="view = 'disable'"><X :size="16" /><span class="tfm-long">Desativar verificação</span><span class="tfm-short">Desativar</span></AppButton>
        </span>
      </template>
      <div v-if="view === 'devices'" class="sp-devices">
        <p class="sp-h">Dispositivos confiáveis</p>
        <p class="sp-p">Não pedem o código em acessos reconhecidos, por 30 dias. Eles não dispensam a confirmação das ações sensíveis.</p>
        <SecurityRow :icon="Laptop" title="Chrome no Windows" meta="Desde 02/12/2026 · até 01/01/2027">
          <template #actions><AppButton variant="ghost" size="sm"><Trash2 :size="16" /> Remover confiança</AppButton></template>
        </SecurityRow>
      </div>
      <SecurityActionBlock v-else-if="view === 'regenerate'" :icon="RefreshCw" title="Gerar novos códigos de recuperação" description="Os códigos de recuperação entram no lugar do aplicativo se você perder o celular." :risks="['Os códigos atuais deixam de funcionar na hora.', 'Os novos aparecem uma única vez: guarde-os antes de fechar a janela.']">
        <template #actions><AppButton><RefreshCw :size="16" /> Gerar novos códigos</AppButton></template>
      </SecurityActionBlock>
      <SecurityActionBlock v-else danger :icon="ShieldAlert" title="Desativar a verificação em duas etapas" description="A conta volta a entrar só com a senha. Recomendamos manter ativa." :risks="['Sua conta passa a depender só da senha: quem a descobrir consegue entrar.', 'Os códigos de recuperação e os dispositivos confiáveis são apagados.', 'Ações sensíveis, como trocar o e-mail ou remover chaves de acesso, passam a pedir só a senha.', 'Para reativar, você precisará configurar o aplicativo de novo.']">
        <template #actions><AppButton variant="dangerous"><X :size="16" /> Desativar verificação</AppButton></template>
        <StepUpPanel level="strong" has-two-factor has-passkeys action-label="desativar a verificação em duas etapas" />
      </SecurityActionBlock>
    </SecurityModal>
    <div class="sp-stack">
      <SecurityOverview :active="pending ? 1 : 3" :total="3">
        <template v-if="pending" #action>
          <AppButton variant="primary"><ShieldCheck :size="16" /> Ativar duas etapas</AppButton>
        </template>
      </SecurityOverview>

      <SecurityCard :icon="Smartphone" title="Verificação em duas etapas" description="Uma segunda chave de segurança nos acessos incomuns: dispositivo novo, IP diferente ou sinal de risco." :active="!pending">
        <template #badge><StatusPill v-if="!pending" tone="success">Ativa</StatusPill><StatusPill v-else tone="warning">Recomendado</StatusPill></template>
        <template #actions><AppButton :variant="pending ? 'primary' : 'default'">{{ pending ? 'Configurar' : 'Gerenciar' }}</AppButton></template>
        <template v-if="!pending">
          <SecurityRow :icon="Laptop" title="Chrome no Windows" meta="Desde 02/12/2026 · até 01/01/2027">
            <template #actions><AppButton variant="ghost" size="sm"><Trash2 :size="16" /> Remover confiança</AppButton></template>
          </SecurityRow>
        </template>
      </SecurityCard>

      <SecurityCard :icon="Fingerprint" title="Chaves de acesso" description="Entre com biometria, rosto ou PIN do dispositivo, sem digitar senha." :active="!pending">
        <template #badge><StatusPill v-if="!pending" tone="success">2 chaves</StatusPill><StatusPill v-else tone="warning">Recomendado</StatusPill></template>
        <template #actions><AppButton variant="primary"><Plus :size="16" /> Adicionar chave</AppButton></template>
        <FormAlert v-if="pending" borderless variant="warning" title="Recuperação em andamento.">A verificação será desativada em 16/12/2026.</FormAlert>
        <template v-if="!pending">
          <SecurityRow :icon="Cloud" title="Mac da Ana" meta="Desde 01/12/2026 · último uso em 10/12/2026">
            <template #badge><StatusPill tone="success">Sincronizada</StatusPill></template>
            <template #actions><AppButton variant="ghost" size="sm"><Pencil :size="16" /></AppButton><AppButton variant="ghost" size="sm"><Trash2 :size="16" /></AppButton></template>
          </SecurityRow>
          <SecurityRow :icon="Laptop" title="iPhone 15" meta="Desde 05/12/2026 · último uso hoje">
            <template #badge><StatusPill>Neste dispositivo</StatusPill></template>
            <template #actions><AppButton variant="ghost" size="sm"><Pencil :size="16" /></AppButton><AppButton variant="ghost" size="sm"><Trash2 :size="16" /></AppButton></template>
          </SecurityRow>
        </template>
      </SecurityCard>

      <SecurityCard :icon="KeyRound" title="Redefinir senha" description="Receba um código por e-mail e cadastre uma nova senha. Depois, entre novamente nos seus dispositivos.">
        <template #badge><StatusPill tone="success">Senha definida</StatusPill></template>
        <template #actions><AppButton><RefreshCw :size="16" /> Redefinir senha</AppButton></template>
        <p class="sp-note">O código de confirmação vai para o e-mail da conta: <strong>ana@exemplo.com</strong>.</p>
      </SecurityCard>
    </div>
  </main>
</template>

<style scoped>
.sp-page { min-height: 100vh; padding: 32px 24px; background: var(--ds-canvas); }
.sp-stack { display: flex; flex-direction: column; gap: 1.25rem; max-width: 960px; margin: 0 auto; }
.sp-note { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
@media (max-width: 768px) { .sp-page { padding: 16px 12px; } }
.sp-devices { display: flex; flex-direction: column; gap: 12px; padding: 20px; border-radius: 12px; background: var(--ds-surface-subtle); }
.sp-h { margin: 0; font-size: var(--ds-font-lg); font-weight: 700; color: var(--ds-text); }
.sp-p { margin: 0; color: var(--ds-text-secondary); line-height: 1.5; }
.sp-foot-actions { display: flex; gap: 12px; margin-left: auto; }
.tfm-short { display: none; }
@media (max-width: 768px) { .sp-foot-actions { flex: 1 1 100%; order: -1; margin-left: 0; } .tfm-long { display: none; } .tfm-short { display: inline; } }
</style>
