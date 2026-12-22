<script setup>
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-vue-next'

const props = defineProps({
  currentPage: { type: Number, required: true },
  totalPages: { type: Number, required: true },
  totalItems: { type: Number, required: true },
  limit: { type: Number, default: 10 },
  showPageJump: { type: Boolean, default: true },
})

const emit = defineEmits(['page-change'])
const pageDraft = ref(String(props.currentPage))
watch(() => props.currentPage, page => { pageDraft.value = String(page) })
function submitPage() {
  const number = Number(pageDraft.value)
  const page = pageDraft.value && Number.isFinite(number) ? Math.min(Math.max(Math.trunc(number), 1), Math.max(props.totalPages, 1)) : props.currentPage
  pageDraft.value = String(page)
  changePage(page)
}

const changePage = (page) => {
  if (page < 1 || page > props.totalPages || page === '...' || page === props.currentPage) {
    return
  }
  emit('page-change', page)
}

const pageNumbers = computed(() => {
  if (props.totalPages <= 7) {
    return Array.from({ length: props.totalPages }, (_, i) => i + 1)
  }

  const pages = new Set()
  pages.add(1)
  pages.add(props.totalPages)

  for (let i = -1; i <= 1; i++) {
    const page = props.currentPage + i
    if (page > 1 && page < props.totalPages) {
      pages.add(page)
    }
  }

  const sortedPages = Array.from(pages).sort((a, b) => a - b)
  const result = []
  for (let i = 0; i < sortedPages.length; i++) {
    result.push(sortedPages[i])
    if (i < sortedPages.length - 1 && sortedPages[i + 1] > sortedPages[i] + 1) {
      result.push('...')
    }
  }
  return result
})

const fromItem = computed(() => (props.currentPage - 1) * props.limit + 1)
const toItem = computed(() => Math.min(props.currentPage * props.limit, props.totalItems))

const isFirstPage = computed(() => props.currentPage === 1)
const isLastPage = computed(() => props.currentPage === props.totalPages)

const summaryText = computed(() => {
  if (props.totalItems === 0) {
    return 'Nenhum item encontrado'
  }
  if (props.totalItems === 1) {
    return 'Mostrando 1 resultado'
  }
  return `Mostrando ${fromItem.value} - ${toItem.value} de ${props.totalItems} resultados`
})
</script>

<template>
  <!-- Padrão único em todos os tamanhos: resumo + números + setas (+ salto
       "Página x de y" quando cabe). Nada de trocar os números por um
       "1 / 4" no celular — ver docs/Design System/componentes.md#paginação -->
  <nav class="pagination-container" aria-label="Paginação">
    <span class="summary-text">{{ summaryText }}</span>
    <div class="pagination-navigation">
      <button type="button" class="btn-nav" :disabled="isFirstPage" aria-label="Primeira página" title="Primeira página" @click="changePage(1)"><ChevronsLeft :size="16" /></button>
      <button type="button" class="btn-nav" :disabled="isFirstPage" aria-label="Página anterior" title="Página anterior" @click="changePage(currentPage - 1)"><ChevronLeft :size="16" /></button>
      <div class="page-numbers">
        <template v-for="(page, index) in pageNumbers" :key="index">
          <span v-if="page === '...'" class="dots" aria-hidden="true">…</span>
          <button v-else type="button" class="btn-page" :class="{ active: page === currentPage }" :aria-label="`Página ${page}`" :aria-current="page === currentPage ? 'page' : undefined" @click="changePage(page)">{{ page }}</button>
        </template>
      </div>
      <button type="button" class="btn-nav" :disabled="isLastPage" aria-label="Próxima página" title="Próxima página" @click="changePage(currentPage + 1)"><ChevronRight :size="16" /></button>
      <button type="button" class="btn-nav" :disabled="isLastPage" aria-label="Última página" title="Última página" @click="changePage(totalPages)"><ChevronsRight :size="16" /></button>
    </div>
    <form v-if="showPageJump" class="page-jump" @submit.prevent="submitPage">
      <span>Página</span>
      <input v-model="pageDraft" type="text" inputmode="numeric" aria-label="Número da página" @input="pageDraft = pageDraft.replace(/\D/g, '')" @blur="submitPage" @keydown.enter.prevent="$event.target.blur()" />
      <span>de {{ totalPages }}</span>
    </form>
  </nav>
</template>

<style scoped>
.pagination-container {
  align-items: center;
  background: var(--ds-surface);
  border-top: 1px solid var(--ds-border-subtle);
  box-sizing: border-box;
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  font-variant-numeric: tabular-nums;
  gap: var(--ds-space-2) var(--ds-space-4);
  justify-content: space-between;
  min-height: 64px;
  padding: var(--ds-space-3) var(--ds-space-5);
  width: 100%;
}

.summary-text {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-xs);
  line-height: var(--ds-leading-normal);
}

.pagination-navigation,
.page-numbers {
  align-items: center;
  display: flex;
  gap: var(--ds-space-1);
}

.page-numbers {
  margin: 0 var(--ds-space-1);
}

.btn-nav,
.btn-page {
  align-items: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--ds-radius-sm);
  color: var(--ds-text-secondary);
  cursor: pointer;
  display: inline-flex;
  flex-shrink: 0;
  font-size: var(--ds-font-sm);
  font-weight: 500;
  height: var(--ds-control-height-sm);
  justify-content: center;
  padding: 0;
  transition: background-color var(--ds-duration-fast) var(--ds-ease), border-color var(--ds-duration-fast) var(--ds-ease), color var(--ds-duration-fast) var(--ds-ease);
  width: var(--ds-control-height-sm);
}

.btn-nav {
  background: var(--ds-surface);
  border-color: var(--ds-border);
  box-shadow: var(--ds-shadow-xs);
}

.btn-nav:hover:not(:disabled),
.btn-page:hover:not(.active) {
  background: var(--ds-surface-muted);
  border-color: var(--ds-border);
  color: var(--ds-text);
}

.btn-nav:disabled {
  background: var(--ds-surface-subtle);
  border-color: var(--ds-border-subtle);
  box-shadow: none;
  color: var(--ds-text-subtle);
  cursor: not-allowed;
}

.btn-page.active {
  background: var(--azul-principal);
  border-color: var(--azul-principal);
  color: var(--ds-surface);
}

.btn-nav:focus-visible,
.btn-page:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
}

.dots {
  color: var(--ds-text-subtle);
  text-align: center;
  width: 24px;
}

.page-jump {
  align-items: center;
  color: var(--ds-text-muted);
  display: flex;
  font-size: var(--ds-font-xs);
  gap: var(--ds-space-2);
}

.page-jump input {
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-control);
  color: var(--ds-text-secondary);
  height: var(--ds-control-height-sm);
  padding: 0 var(--ds-space-1);
  text-align: center;
  width: 44px;
}

.page-jump input:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
}

/* Celular: mesmo padrão, só muda o arranjo — resumo centrado em cima e a
   navegação completa (números inclusive) centrada embaixo. O salto
   "Página x de y" é o único item ocultado, por falta de espaço. */
@media (max-width: 768px) {
  .pagination-container {
    justify-content: center;
    min-height: 0;
    padding: var(--ds-space-3) var(--ds-space-4);
  }

  .summary-text {
    text-align: center;
    width: 100%;
  }

  .page-jump {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .btn-nav,
  .btn-page {
    transition: none;
  }
}
</style>
