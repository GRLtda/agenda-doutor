<script setup>
// Lista de Contas e Caixa: grupos com título, linhas vindas de quem usa e mais itens ao chegar no fim.
// Espaços: "actions" (botões do bloco), "row" ({ item }), "aside" ({ group }, no título do grupo) e "empty" (botão do vazio).
import { ref, watch } from 'vue'
import { useElementVisibility } from '@vueuse/core'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'

const props = defineProps({
  title: { type: String, required: true },
  hint: { type: String, default: '' },
  groups: { type: Array, required: true }, // [[nome, itens]]
  mode: { type: String, default: '' }, // 'new' | 'more' | 'quiet' | ''
  hasMore: Boolean,
  error: { type: String, default: '' },
  empty: { type: Object, required: true }, // { title, text }
  nouns: { type: Array, required: true }, // ['conta', 'contas']
})
const emit = defineEmits(['more', 'retry'])
const count = () => props.groups.reduce((sum, [, items]) => sum + items.length, 0)
const end = ref(null)
const endVisible = useElementVisibility(end)
watch([endVisible, () => props.mode], ([visible, busy]) => { if (visible && !busy && props.hasMore && !props.error) emit('more') })
</script>

<template>
  <PatientPanel class="finance-list" :title="title" :hint="hint" flush :aria-busy="mode === 'new'">
    <template #actions><slot name="actions" /></template>
    <ul v-if="mode === 'new'" aria-hidden="true"><li v-for="n in 8" :key="n" class="waiting"><AppSkeleton width="40px" height="40px" border-radius="50%" /><span><AppSkeleton :width="n % 2 ? '62%' : '48%'" height="14px" /><AppSkeleton width="76%" height="12px" /></span><AppSkeleton width="72px" height="14px" /></li></ul>
    <div v-else-if="!groups.length && error" class="note" role="alert">
      <strong>Não carregou</strong>
      <p>{{ error }}</p>
      <AppButton size="sm" variant="outline" @click="emit('retry')">Tentar de novo</AppButton>
    </div>
    <div v-else-if="!groups.length" class="note">
      <strong>{{ empty.title }}</strong>
      <p>{{ empty.text }}</p>
      <slot name="empty" />
    </div>
    <template v-else>
      <section v-for="[name, items] in groups" :key="name" :aria-label="name">
        <h3><span>{{ name }}</span><slot name="aside" :group="name" /></h3>
        <ul><li v-for="item in items" :key="item._id"><slot name="row" :item="item" /></li></ul>
      </section>
      <div ref="end" class="end">
        <AppButton v-if="error" size="sm" variant="outline" @click="emit('more')">Não carregou. Tentar de novo</AppButton>
        <AppSkeleton v-else-if="hasMore" width="140px" height="14px" />
        <template v-else>{{ count() }} {{ count() === 1 ? nouns[0] : nouns[1] }}</template>
      </div>
    </template>
  </PatientPanel>
</template>

<style scoped>
.finance-list :deep(> .card) { scrollbar-width: none; }
ul, p { margin: 0; padding: 0; list-style: none; }
h3 { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); min-height: 30px; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
li + li { border-top: 1px solid var(--ds-border); }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting span { display: grid; flex: 1; gap: 8px; }
.end { display: grid; flex: none; place-items: center; min-height: 48px; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); min-height: 260px; padding: var(--ds-space-8, 2rem) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; text-wrap: balance; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
</style>
