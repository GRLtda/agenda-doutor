<script setup>
// Seletor de emojis do chat: busca em português, usados recentemente e categorias com atalho.
import { computed, nextTick, onMounted, ref } from 'vue'
import { Clock3, Hand, HeartHandshake, PartyPopper, Smile, Stethoscope } from 'lucide-vue-next'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import { EMOJI_CATEGORIES, recentEmojis, rememberEmoji, searchEmojis } from '../chatEmojis'

const emit = defineEmits(['pick'])
const ICONS = { recent: Clock3, faces: Smile, hands: Hand, hearts: HeartHandshake, clinic: Stethoscope, party: PartyPopper }
const search = ref('')
const recent = ref(recentEmojis().map(char => ({ char, words: '' })))
const active = ref('recent')
const list = ref(null)
const results = computed(() => searchEmojis(search.value))
const sections = computed(() => [{ id: 'recent', label: 'Usados recentemente', items: recent.value }, ...EMOJI_CATEGORIES])

function pick(char) {
  rememberEmoji(char) // a faixa de recentes só muda na próxima abertura, para nada pular sob o mouse
  emit('pick', char)
}
async function goTo(id) {
  search.value = ''
  active.value = id
  await nextTick()
  const section = list.value?.querySelector(`[data-section="${id}"]`)
  if (section) list.value.scrollTop = section.offsetTop
}
function onScroll() {
  if (search.value.trim()) return
  const top = list.value.scrollTop + 12
  for (const section of list.value.querySelectorAll('[data-section]')) if (section.offsetTop <= top) active.value = section.dataset.section
}
const root = ref(null)
onMounted(() => root.value?.querySelector('input')?.focus({ preventScroll: true }))
</script>

<template>
  <div ref="root" class="emoji" role="dialog" aria-label="Emojis">
    <div class="emoji__search"><AppSearchInput v-model="search" placeholder="Buscar emoji" aria-label="Buscar emoji" /></div>
    <div ref="list" class="emoji__list ds-scroll" @scroll.passive="onScroll">
      <template v-if="search.trim()">
        <div v-if="results.length" class="emoji__grid">
          <button v-for="e in results" :key="e.char" type="button" :title="e.words" :aria-label="`Inserir ${e.char} ${e.words}`" @click="pick(e.char)">{{ e.char }}</button>
        </div>
        <p v-else class="emoji__empty">Nenhum emoji com “{{ search.trim() }}”.</p>
      </template>
      <template v-else>
        <section v-for="s in sections" :key="s.id" :data-section="s.id">
          <h3>{{ s.label }}</h3>
          <div class="emoji__grid">
            <button v-for="e in s.items" :key="e.char" type="button" :title="e.words || undefined" :aria-label="`Inserir ${e.char} ${e.words}`" @click="pick(e.char)">{{ e.char }}</button>
          </div>
        </section>
      </template>
    </div>
    <div class="emoji__tabs" role="group" aria-label="Categorias">
      <button v-for="s in sections" :key="s.id" type="button" :class="{ 'is-on': !search.trim() && active === s.id }" :aria-pressed="!search.trim() && active === s.id" :aria-label="s.label" :title="s.label" @click="goTo(s.id)">
        <component :is="ICONS[s.id]" :size="18" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.emoji { display: flex; flex-direction: column; width: min(360px, calc(100vw - 24px)); height: 380px; max-height: 60dvh; overflow: hidden; }
.emoji__search { padding: var(--ds-space-3) var(--ds-space-3) var(--ds-space-2); }
.emoji__list { position: relative; flex: 1; min-height: 0; overflow-y: auto; padding: 0 var(--ds-space-3) var(--ds-space-2); }
.emoji__list h3 { position: sticky; top: 0; z-index: 1; margin: 0; padding: var(--ds-space-2) 2px; background: var(--ds-surface); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
.emoji__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 2px; }
.emoji__grid button { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; padding: 0; border: 0; border-radius: var(--ds-radius-sm); background: transparent; font-size: 24px; line-height: 1; cursor: pointer; transition: transform var(--ds-duration-fast) var(--ds-ease), background-color var(--ds-duration-fast) var(--ds-ease); }
.emoji__grid button:hover { background: var(--ds-surface-subtle); transform: scale(1.12); }
.emoji__grid button:focus-visible, .emoji__tabs button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.emoji__empty { margin: 0; padding: var(--ds-space-8) var(--ds-space-3); text-align: center; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.emoji__tabs { display: flex; border-top: 1px solid var(--ds-border-subtle); }
.emoji__tabs button { flex: 1; display: flex; align-items: center; justify-content: center; height: 42px; padding: 0; border: 0; border-top: 2px solid transparent; background: transparent; color: var(--ds-text-muted); cursor: pointer; }
.emoji__tabs button:hover { color: var(--ds-text); background: var(--ds-surface-subtle); }
.emoji__tabs button.is-on { border-top-color: var(--azul-principal); color: var(--azul-principal); }
@media (prefers-reduced-motion: reduce) { .emoji__grid button { transition: none; } .emoji__grid button:hover { transform: none; } }
</style>
