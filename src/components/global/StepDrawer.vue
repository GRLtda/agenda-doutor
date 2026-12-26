<script setup>
// Padrão único de sidebar com etapas. Contrato e regras: docs/sidebar-etapas.md
// Modelo aprovado: docs/Design System/modelo-sidebar-etapas.html
import { computed, ref, useSlots, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { AlertCircle, ArrowLeft, Check, ChevronRight, X } from 'lucide-vue-next'
import SideDrawer from '@/components/global/SideDrawer.vue'
import AppButton from '@/components/global/AppButton.vue'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  // Subtítulo como etiqueta cinza (ex.: dia e horário em Detalhes do agendamento).
  subtitleBadge: { type: Boolean, default: false },
  // [{ label: 'Resumo', description: '3 procedimentos' }]. A descrição é o resumo vivo da etapa (só na web).
  // Sem steps, o painel tem uma etapa só (sem barras): título, conteúdo e rodapé.
  steps: { type: Array, default: () => [{ label: '' }] },
  // Etapa atual, de 1 até steps.length. Use v-model:step.
  step: { type: Number, default: 1 },
  // Primeira etapa disponível. Em edições que pulam etapas iniciais, ela mostra Cancelar no lugar de Voltar.
  firstStep: { type: Number, default: 1 },
  size: { type: String, default: 'wide' },
  // Onde o painel é montado (padrão: body). Use para painéis abertos dentro de outro contêiner.
  teleportTo: { type: [String, Object], default: 'body' },
  // Painel só de leitura: sem ação final. O botão da esquerda vira o único do rodapé (use cancel-label="Fechar").
  hideFinish: { type: Boolean, default: false },
  // Rodapé de ações lado a lado (sem botão da esquerda): ação final à esquerda, ocupando o espaço,
  // e os botões do meio logo depois (ex.: Detalhes do agendamento: Confirmar, Cancelar, Excluir).
  // O fechar fica no círculo de fora (web) ou no X do cabeçalho (celular).
  actionsFooter: { type: Boolean, default: false },
  // No celular, o espaço `aside` fica ao lado do título (ex.: foto), em vez de descer para uma linha própria.
  asideBesideTitle: { type: Boolean, default: false },
  // Painel secundário ao lado (ex.: Detalhes do agendamento > Execuções). Conteúdo no slot "secondary".
  secondaryOpen: { type: Boolean, default: false },
  secondaryLabel: { type: String, default: 'Painel secundário' },
  cancelLabel: { type: String, default: 'Cancelar' },
  finishLabel: { type: String, default: 'Finalizar' },
  // Fábrica: com type Object/Function o Vue chamaria o componente se o default fosse o próprio ícone.
  finishIcon: { type: [Object, Function], default: () => Check },
  retryLabel: { type: String, default: 'Tentar finalizar de novo' },
  retryShortLabel: { type: String, default: 'Tentar de novo' },
  // Carregando: o botão final mostra o carregamento e o resto fica desabilitado.
  loading: { type: Boolean, default: false },
  finishDisabled: { type: Boolean, default: false },
  // Desabilita o Continuar enquanto a tela verifica algo (ex.: disponibilidade de horário).
  nextDisabled: { type: Boolean, default: false },
  // Motivo da falha, já em linguagem do usuário. Aparece acima dos botões.
  error: { type: String, default: '' },
  errorTitle: { type: String, default: 'Não foi possível finalizar.' },
  // Opcional. Recebe a etapa atual e devolve false (ou Promise<false>) para bloquear o avanço.
  beforeNext: { type: Function, default: null },
  // Classe extra para o corpo, quando a tela precisa de fundo próprio.
  bodyClass: { type: String, default: '' },
  // Conclusão com sucesso: o cabeçalho ganha a celebração `.ds-celebrate` (degradê verde, faixa de luz
  // e ondulação suaves, de motion.css) junto do StepSuccess no corpo. Ligue quando a tela de sucesso aparecer.
  success: { type: Boolean, default: false },
})

const emit = defineEmits(['update:step', 'close', 'finish', 'next', 'back', 'close-secondary'])
const slots = useSlots()
const isMobile = useMediaQuery('(max-width: 768px)')
const buttonSize = computed(() => (isMobile.value ? 'lg' : 'md'))
const hasMiddle = computed(() => !!slots['footer-middle'])
const bodyEl = ref(null)

const total = computed(() => props.steps.length)
const current = computed(() => Math.min(Math.max(Number(props.step) || 1, props.firstStep), total.value))
const isFirst = computed(() => current.value <= props.firstStep)
const isLast = computed(() => current.value === total.value)
const backLabel = computed(() => (isFirst.value ? props.cancelLabel : 'Voltar'))
const finishText = computed(() => (props.error ? props.retryLabel : props.finishLabel))

function stepState(index) {
  const id = index + 1
  if (id === current.value) return 'is-current'
  return id < current.value ? 'is-done' : ''
}

// Só dá para voltar a uma etapa já concluída. Avançar é sempre pelo Continuar, que valida.
function goTo(id) {
  if (props.loading || id >= current.value || id < props.firstStep) return
  emit('update:step', id)
  emit('back', id)
}

function goBack(close) {
  if (props.loading) return
  if (isFirst.value) {
    close()
    return
  }
  emit('update:step', current.value - 1)
  emit('back', current.value - 1)
}

async function goNext() {
  if (props.loading || isLast.value) return
  if (props.beforeNext && (await props.beforeNext(current.value)) === false) return
  emit('update:step', current.value + 1)
  emit('next', current.value + 1)
}

function finish() {
  if (props.loading || props.finishDisabled) return
  emit('finish')
}

// Cada etapa abre no topo, também depois de Voltar.
watch(current, () => {
  bodyEl.value?.closest('.drawer-body')?.scrollTo?.({ top: 0 })
})
// A tela de sucesso também abre no topo, para o check animado aparecer inteiro.
watch(() => props.success, (on) => {
  if (on) bodyEl.value?.closest('.drawer-body')?.scrollTo?.({ top: 0 })
})
</script>

<template>
  <SideDrawer
    :size="size"
    :teleport-to="teleportTo"
    :secondary-open="secondaryOpen"
    :secondary-label="secondaryLabel"
    body-class="sd-host"
    @close="emit('close')"
    @close-secondary="emit('close-secondary')"
  >
    <template v-if="$slots.secondary" #secondary><slot name="secondary" /></template>

    <template #header="{ close }">
      <header class="sd-header" :class="{ 'ds-celebrate': success }">
        <div class="sd-title">
          <h2>{{ title }}</h2>
          <p v-if="subtitle" :class="{ 'is-badge': subtitleBadge }">{{ subtitle }}</p>
        </div>
        <div v-if="$slots.aside" class="sd-aside" :class="{ 'is-beside': asideBesideTitle }"><slot name="aside" /></div>
        <!-- Só no celular. Na web o SideDrawer já desenha o botão redondo fora do painel. -->
        <button type="button" class="sd-close" aria-label="Fechar" @click="close"><X :size="18" /></button>
      </header>

      <!-- Painel de etapa única: sem barras, só título, conteúdo e rodapé. -->
      <nav v-if="total > 1" class="sd-steps" :style="{ '--sd-n': total }" aria-label="Etapas">
        <button
          v-for="(item, index) in steps"
          :key="index"
          type="button"
          class="sd-step"
          :class="stepState(index)"
          :aria-current="index + 1 === current ? 'step' : undefined"
          :disabled="loading || index + 1 > current || index + 1 < firstStep"
          @click="goTo(index + 1)"
        >
          <span class="sd-step-bar" aria-hidden="true"></span>
          <span class="sd-step-text">
            <span class="sd-step-label">{{ index + 1 }}. {{ item.label }}</span>
            <span v-if="item.description" class="sd-step-desc">{{ item.description }}</span>
          </span>
        </button>
      </nav>
    </template>

    <div ref="bodyEl" class="sd-body" :class="bodyClass">
      <slot :step="current" />
    </div>

    <template #footer="{ close }">
      <footer class="sd-footer">
        <div v-if="error" class="sd-alert" role="alert">
          <AlertCircle :size="16" aria-hidden="true" />
          <span><strong>{{ errorTitle }}</strong> {{ error }}</span>
        </div>
        <div class="sd-row" :class="{ 'has-middle': hasMiddle, 'is-solo': hideFinish && isLast && !actionsFooter, 'is-actions': actionsFooter, 'no-primary': actionsFooter && hideFinish }">
          <AppButton v-if="!actionsFooter" class="sd-back" variant="default":size="buttonSize" :disabled="loading" @click="goBack(close)">
            <component :is="isFirst ? X : ArrowLeft" :size="16" aria-hidden="true" />
            <span class="sd-back-label">{{ backLabel }}</span>
          </AppButton>

          <div class="sd-middle"><slot name="footer-middle" /></div>

          <AppButton
            v-if="!isLast"
            class="sd-primary"
            variant="primary"
            :size="buttonSize"
            :disabled="loading || nextDisabled"
            @click="goNext"
          >
            Continuar<ChevronRight :size="16" aria-hidden="true" />
          </AppButton>
          <AppButton
            v-else-if="!hideFinish"
            class="sd-primary"
            variant="primary"
            :size="buttonSize"
            :loading="loading"
            :disabled="finishDisabled"
            @click="finish"
          >
            <component :is="finishIcon" :size="16" aria-hidden="true" />
            <template v-if="error">
              <span class="sd-long">{{ finishText }}</span><span class="sd-short" aria-hidden="true">{{ retryShortLabel }}</span>
            </template>
            <template v-else>{{ finishText }}</template>
          </AppButton>
        </div>
      </footer>
      <!-- Camada sobre o rodapé (ex.: folha de confirmação), posicionada em relação ao painel. -->
      <slot name="overlay" />
    </template>
  </SideDrawer>
</template>

<style scoped>
/* Corpo sem padding no SideDrawer: o StepDrawer controla o espaçamento. */
:global(.drawer-body.sd-host) { padding: 0; gap: 0; }

.sd-header {
  padding: 20px 24px 16px;
  display: flex;
  align-items: flex-start;
  gap: 16px;
  border-bottom: 1px solid var(--ds-border-subtle);
  color: var(--ds-slate-900);
}
.sd-title { flex: 1; min-width: 0; }
.sd-title h2 { margin: 0; font-size: var(--ds-font-xl); font-weight: 600; line-height: 1.3; }
.sd-title p { margin: 4px 0 0; color: var(--ds-slate-500); font-size: var(--ds-font-base); }
.sd-title p.is-badge { width: fit-content; padding: 2px 8px; border-radius: 4px; background: var(--ds-slate-100); font-size: var(--ds-font-xs); font-weight: 500; }
.sd-aside { text-align: right; flex-shrink: 0; }
.sd-aside :slotted(span) { display: block; font-size: var(--ds-font-xs); color: var(--ds-slate-500); }
.sd-aside :slotted(strong) { display: block; font-size: 22px; font-weight: 650; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }

/* Só celular: na web o botão de fechar fica fora do painel (SideDrawer). */
.sd-close {
  display: none;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: var(--ds-radius-sm);
  background: var(--ds-slate-100);
  color: var(--ds-slate-700);
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}
.sd-close:hover { background: var(--ds-slate-200); }

.sd-steps {
  display: grid;
  grid-template-columns: repeat(var(--sd-n), minmax(0, 1fr));
  gap: 8px;
  padding: 16px 24px;
  border-bottom: 1px solid var(--ds-border-subtle);
}
.sd-step {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: none;
  background: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
  min-width: 0;
}
.sd-step:disabled { cursor: default; }
.sd-step-bar { display: block; height: 4px; border-radius: 999px; background: var(--ds-border); transition: background-color 250ms ease; }
.sd-step.is-current .sd-step-bar { background: var(--azul-principal); }
.sd-step.is-done .sd-step-bar { background: var(--ds-emerald-500); }
.sd-step-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.sd-step-label { font-size: var(--ds-font-base); font-weight: 500; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sd-step.is-current .sd-step-label { font-weight: 600; color: var(--ds-slate-900); }
.sd-step.is-done .sd-step-label { color: var(--ds-emerald-700); }
.sd-step-desc { font-size: var(--ds-font-xs); color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.sd-body {
  flex: 1;
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--ds-slate-900);
  font-size: var(--ds-font-base);
}

.sd-footer {
  border-top: 1px solid var(--ds-border-subtle);
  padding: 14px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--branco);
}
.sd-alert {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--ds-red-50);
  border: 1px solid var(--ds-red-200);
  color: var(--ds-red-900);
  font-size: var(--ds-font-sm);
  line-height: 1.5;
}
.sd-alert svg { flex-shrink: 0; margin-top: 2px; }
.sd-alert strong { font-weight: 600; }

/* Voltar na ponta esquerda, Continuar na ponta direita, botões do meio centralizados entre eles. */
.sd-row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; }
.sd-middle { display: flex; justify-content: center; align-items: center; gap: 8px; min-width: 0; }
.sd-short { display: none; }

/* Ações lado a lado: a ação final ocupa o espaço e vem primeiro; os botões do meio ficam depois dela. */
.sd-row.is-actions { display: flex; }
.sd-row.is-actions .sd-primary { order: 1; flex: 1; min-width: 0; }
.sd-row.is-actions .sd-middle { order: 2; flex: 0 0 auto; justify-content: flex-start; }
.sd-row.is-actions.no-primary { justify-content: flex-end; }

.sd-step:focus-visible, .sd-close:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }

@media (max-width: 768px) {
  .sd-header, .sd-steps, .sd-body, .sd-footer { padding-left: 16px; padding-right: 16px; }
  .sd-body { padding-top: 16px; padding-bottom: 16px; }
  .sd-close { display: flex; }

  /* Informação à direita desce para uma linha própria, para o título não ficar espremido. */
  .sd-header { flex-wrap: wrap; row-gap: 10px; }
  .sd-aside {
    order: 3;
    flex: 1 0 100%;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    text-align: left;
    padding-top: 10px;
    border-top: 1px solid var(--ds-border-subtle);
  }
  .sd-aside.is-beside { order: -1; flex: none; padding-top: 0; border-top: 0; }
  .sd-aside :slotted(strong) { font-size: var(--ds-font-xl); }

  .sd-step-label { font-size: var(--ds-font-sm); }
  .sd-step-desc { display: none; }

  /* Voltar vira só ícone na ponta esquerda; Continuar ocupa o resto. */
  .sd-footer { padding-bottom: calc(14px + env(safe-area-inset-bottom)); }
  .sd-row { grid-template-columns: 44px auto 1fr; }
  .sd-row:not(.has-middle) { grid-template-columns: 44px 1fr; }
  .sd-row:not(.has-middle) .sd-middle { display: none; }
  .sd-middle { justify-content: flex-start; }
  .sd-back { width: 44px; padding: 0; }
  .sd-back-label { display: none; }
  /* Só o botão da esquerda (painel de leitura): ocupa a largura toda, com o nome. */
  .sd-row.is-solo { grid-template-columns: 1fr; }
  .sd-row.is-solo .sd-middle { display: none; }
  .sd-row.is-solo .sd-back { width: 100%; padding: 0 1.5rem; }
  .sd-row.is-solo .sd-back-label { display: inline; }
  .sd-primary { width: 100%; min-width: 0; }
  .sd-row.is-actions { display: flex; }
  .sd-row.is-actions .sd-middle { display: flex; }
  .sd-long { display: none; }
  .sd-short { display: inline; }
}
</style>
