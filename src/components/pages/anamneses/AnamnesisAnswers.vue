<script setup>
// O que a pessoa respondeu, pergunta por pergunta. Rola por dentro; em espaço estreito, a página é que rola.
import AppSkeleton from '@/components/global/AppSkeleton.vue'
defineProps({ rows: { type: Array, required: true }, loading: Boolean, label: { type: String, required: true } }) // rows: utils/anamnesisAnswers.js
</script>

<template>
  <div class="reader" tabindex="0" role="region" :aria-label="label" :aria-busy="loading">
    <ul v-if="loading" aria-hidden="true"><li v-for="n in 7" :key="n"><AppSkeleton :width="`${70 - (n % 3) * 14}%`" height="14px" /><AppSkeleton width="24%" height="12px" /></li></ul>
    <dl v-else-if="rows.length">
      <div v-for="row in rows" :key="row.id" :class="{ 'is-child': row.level, 'is-long': row.isLong }">
        <dt><span class="number">{{ row.label }}</span>{{ row.title }}</dt>
        <dd :class="{ yes: row.text === 'Sim', no: row.text === 'Não' || !row.text }">{{ row.text || 'Sem resposta' }}</dd>
      </div>
    </dl>
    <p v-else>Esta anamnese não tem respostas gravadas.</p>
  </div>
</template>

<style scoped>
ul, dl, dd, p { margin: 0; padding: 0; list-style: none; }
li { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
li + li { border-top: 1px solid var(--ds-border); }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
/* As respostas rolam dentro do bloco: a tela continua terminando na mesma linha do menu. */
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
dl > div { display: flex; align-items: baseline; justify-content: space-between; gap: var(--ds-space-4); padding: 12px var(--ds-space-4); }
dl > div + div:not(.is-child) { border-top: 1px solid var(--ds-border); }
dl > .is-long { display: grid; gap: 6px; justify-content: stretch; }
dt { position: relative; padding-left: 28px; font-size: var(--ds-font-base); line-height: 1.45; overflow-wrap: anywhere; color: var(--ds-text-secondary); }
.number { position: absolute; left: 0; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-subtle); }
dd { flex: 0 0 auto; max-width: 50%; font-size: var(--ds-font-base); font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; white-space: pre-line; color: var(--ds-text); }
.is-long dd { max-width: none; padding-left: 28px; font-weight: 500; }
/* O "Sim" é o que o profissional procura; o "Não" fica apagado. */
.yes { padding: 1px 12px; border-radius: 99px; background: var(--ds-surface-brand); color: var(--azul-principal); }
.no { font-weight: 400; color: var(--ds-text-muted); }
.is-child { position: relative; margin-left: 28px; padding-top: 4px !important; }
.is-child::before { content: ''; position: absolute; top: 0; bottom: 10px; left: 6px; width: 2px; border-radius: 2px; background: var(--ds-border); }
p { padding: var(--ds-space-5) var(--ds-space-4); font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }

@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  dl > div { padding-inline: var(--ds-space-3); }
}
</style>
