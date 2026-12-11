<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Compass,
  CalendarDays,
  Stethoscope,
  UsersRound,
  WalletCards,
  Workflow,
  Package,
  Settings2,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Play,
  Check,
  CheckCircle2,
  BookOpen,
  Info,
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { getTutorialCatalog } from '@/api/tutorials'
import TutorialModuleCard from './TutorialModuleCard.vue'
import TutorialVideoPlayer from './TutorialVideoPlayer.vue'
import { TUTORIAL_MODULES, TUTORIAL_LESSONS, normalizeSearch, searchTutorials } from '../catalog'
import { TUTORIAL_VIDEOS, lessonVideoSource, catalogVideos } from '../videos'
import { useTutorialProgress } from '../useTutorialProgress'

const props = defineProps({
  userId: { type: String, default: '' },
  videos: { type: Object, default: null },
})
const route = useRoute(),
  router = useRouter()
const icons = {
  Compass,
  CalendarDays,
  Stethoscope,
  UsersRound,
  WalletCards,
  Workflow,
  Package,
  Settings2,
  Sparkles,
}
const query = ref('')
const searchOpen = ref(false)
const searchRoot = ref(null)
const activeResult = ref(-1)
const searchListId = useId()
const remoteVideos = ref({}),
  catalogLoading = ref(false),
  catalogError = ref(''),
  reload = ref(0)
const videoSources = computed(() => props.videos || { ...TUTORIAL_VIDEOS, ...remoteVideos.value })
watch(
  () => [props.userId, props.videos, reload.value],
  async ([userId, videos], _old, cleanup) => {
    remoteVideos.value = {}
    catalogError.value = ''
    catalogLoading.value = false
    if (videos || !userId) return
    const controller = new AbortController()
    cleanup(() => controller.abort())
    catalogLoading.value = true
    try {
      const data = await getTutorialCatalog(controller.signal)
      if (!controller.signal.aborted) remoteVideos.value = catalogVideos(data)
    } catch {
      if (!controller.signal.aborted)
        catalogError.value =
          'Não conseguimos atualizar as aulas disponíveis. Confira sua conexão e tente novamente.'
    } finally {
      if (!controller.signal.aborted) catalogLoading.value = false
    }
  },
  { immediate: true },
)
const { watched, lastLesson, sessionOnly, remember, toggleWatched, markWatched, unmarkWatched } =
  useTutorialProgress(() => props.userId)
const selectedLesson = computed(
  () => TUTORIAL_LESSONS.find((lesson) => lesson.id === route.query.aula) || null,
)
const selectedModule = computed(() =>
  TUTORIAL_MODULES.find((module) => module.id === selectedLesson.value?.moduleId),
)
const selectedIndex = computed(() =>
  TUTORIAL_LESSONS.findIndex((lesson) => lesson.id === selectedLesson.value?.id),
)
const previous = computed(() => TUTORIAL_LESSONS[selectedIndex.value - 1])
const next = computed(() => TUTORIAL_LESSONS[selectedIndex.value + 1])
const searching = computed(() => !!normalizeSearch(query.value))
const results = computed(() => searchTutorials(query.value))
const showSearchResults = computed(() => searchOpen.value && searching.value)
watch(query, () => {
  activeResult.value = -1
  searchOpen.value = true
})
function closeSearchOnBlur(event) {
  if (!searchRoot.value?.contains(event.relatedTarget)) {
    searchOpen.value = false
    activeResult.value = -1
  }
}
async function onSearchKeydown(event) {
  if (event.key === 'Escape' && showSearchResults.value) {
    event.preventDefault()
    searchOpen.value = false
    activeResult.value = -1
    return
  }
  if (event.target.tagName !== 'INPUT' || !searching.value) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    searchOpen.value = true
    if (!results.value.length) return
    const step = event.key === 'ArrowDown' ? 1 : -1
    activeResult.value =
      activeResult.value < 0
        ? step === 1
          ? 0
          : results.value.length - 1
        : (activeResult.value + step + results.value.length) % results.value.length
    await nextTick()
    document
      .getElementById(`${searchListId}-option-${activeResult.value}`)
      ?.scrollIntoView?.({ block: 'nearest' })
  } else if (event.key === 'Enter' && showSearchResults.value && activeResult.value >= 0) {
    event.preventDefault()
    select(results.value[activeResult.value])
  }
}
const available = computed(
  () =>
    TUTORIAL_LESSONS.filter((lesson) => lessonVideoSource(lesson.id, videoSources.value)).length,
)
const canWatch = computed(() => !!lessonVideoSource(selectedLesson.value?.id, videoSources.value))
const resume = computed(() => TUTORIAL_LESSONS.find((lesson) => lesson.id === lastLesson.value))
const moduleOptions = TUTORIAL_MODULES.map((module) => ({
  value: module.id,
  label: module.title,
}))
watch(
  selectedLesson,
  (lesson) => {
    if (lesson) remember(lesson.id)
  },
  { immediate: true },
)
function select(lesson) {
  query.value = ''
  searchOpen.value = false
  router.push({ name: 'ajuda', query: { ...route.query, aba: undefined, aula: lesson.id } })
}
function back() {
  query.value = ''
  router.push({ name: 'ajuda', query: { ...route.query, aula: undefined } })
}
function selectModule(id) {
  const module = TUTORIAL_MODULES.find((item) => item.id === id)
  if (module) select(module.lessons[0])
}
const autoMarked = ref(null)
let autoTimer
function onEnded() {
  const id = selectedLesson.value?.id
  if (!id || !canWatch.value) return
  if (markWatched(id)) {
    autoMarked.value = id
    clearTimeout(autoTimer)
    autoTimer = setTimeout(() => (autoMarked.value = null), 8000)
  }
}
function undoAuto() {
  if (autoMarked.value) unmarkWatched(autoMarked.value)
  autoMarked.value = null
}
watch(selectedLesson, () => (autoMarked.value = null))
const doneCount = computed(() => watched.value.length)
const progressPct = computed(() => Math.round((doneCount.value / TUTORIAL_LESSONS.length) * 100))
const moduleDone = computed(
  () => selectedModule.value?.lessons.filter((l) => watched.value.includes(l.id)).length || 0,
)
const modulePct = computed(() =>
  selectedModule.value
    ? Math.round((moduleDone.value / selectedModule.value.lessons.length) * 100)
    : 0,
)
function mark() {
  if (canWatch.value) toggleWatched(selectedLesson.value.id)
}
function publishedCount(module) {
  return module.lessons.filter((lesson) => lessonVideoSource(lesson.id, videoSources.value)).length
}
</script>

<template>
  <section class="tutorial-library" aria-label="Biblioteca de tutoriais">
    <div class="library-toolbar" :class="{ 'lesson-toolbar': selectedLesson }">
      <div v-if="!selectedLesson">
        <p class="library-label">Um passo de cada vez</p>
        <h2>O que você quer aprender hoje?</h2>
      </div>
      <AppButton v-if="selectedLesson && !catalogLoading" variant="ghost" size="lg" @click="back">
        <ArrowLeft :size="16" aria-hidden="true" /> Todos os módulos
      </AppButton>
      <div class="toolbar-controls">
        <div v-if="selectedLesson && !catalogLoading" class="module-select">
          <StyledSelect
            :model-value="selectedModule.id"
            :options="moduleOptions"
            aria-label="Escolher módulo"
            @update:model-value="selectModule"
          />
        </div>
        <div
          ref="searchRoot"
          class="tutorial-search"
          @focusin="searchOpen = true"
          @focusout="closeSearchOnBlur"
          @keydown="onSearchKeydown"
        >
          <AppSearchInput
            v-model="query"
            name="tutorial-search"
            placeholder="Buscar por assunto..."
            aria-label="Buscar tutoriais"
            :input-attrs="{
              maxlength: 200,
              role: 'combobox',
              'aria-autocomplete': 'list',
              'aria-expanded': showSearchResults,
              'aria-controls': showSearchResults ? searchListId : undefined,
              'aria-activedescendant':
                showSearchResults && activeResult >= 0
                  ? `${searchListId}-option-${activeResult}`
                  : undefined,
            }"
          />
          <div v-if="showSearchResults" class="search-popover">
            <p class="results-count" role="status">
              {{ results.length }}
              {{ results.length === 1 ? 'aula encontrada' : 'aulas encontradas' }}
            </p>
            <div v-if="!results.length" class="search-empty">
              Não encontramos essa aula. Tente outro assunto.
            </div>
            <div
              :id="searchListId"
              class="search-results ds-scroll"
              role="listbox"
              aria-label="Resultados da busca"
            >
              <button
                v-for="(lesson, index) in results"
                :id="`${searchListId}-option-${index}`"
                :key="lesson.id"
                type="button"
                role="option"
                :aria-selected="index === activeResult"
                class="search-result"
                :class="{ active: index === activeResult }"
                @mousedown.prevent
                @click="select(lesson)"
              >
                <span class="lesson-index">{{ lesson.id }}</span>
                <span class="result-text"
                  ><strong>{{ lesson.title }}</strong
                  ><small>{{ lesson.moduleTitle }}</small></span
                >
                <span v-if="!lessonVideoSource(lesson.id, videoSources)" class="soon"
                  >Em breve</span
                >
                <ArrowRight :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="catalogError" class="availability-note" role="alert">
      <p>{{ catalogError }}</p>
      <AppButton variant="outline" size="sm" @click="reload++">Tentar novamente</AppButton>
    </div>
    <div v-if="catalogLoading" role="status" aria-label="Carregando aulas">
      <AppSkeleton height="280px" width="100%" />
    </div>
    <template v-else-if="selectedLesson">
      <div class="lesson-workspace">
        <article class="lesson-panel">
          <TutorialVideoPlayer
            :key="selectedLesson.id"
            :video="lessonVideoSource(selectedLesson.id, videoSources) || ''"
            :title="selectedLesson.title"
            @ended="onEnded"
          />
          <div class="lesson-information">
            <div class="lesson-copy">
              <p class="lesson-kicker">
                Módulo {{ selectedModule.number }} <span aria-hidden="true">/</span>
                {{ selectedModule.title }} <span aria-hidden="true">/</span> Aula
                {{ selectedLesson.id }}
              </p>
              <h3>{{ selectedLesson.title }}</h3>
              <p class="lesson-summary">{{ selectedModule.description }}</p>
            </div>
            <div class="lesson-actions">
              <AppButton
                class="mark-button"
                :class="{ done: watched.includes(selectedLesson.id) }"
                :variant="watched.includes(selectedLesson.id) ? 'outline' : 'primary'"
                :disabled="!canWatch"
                :aria-pressed="watched.includes(selectedLesson.id)"
                @click="mark"
                ><Check :size="16" aria-hidden="true" />
                {{
                  watched.includes(selectedLesson.id) ? 'Assistida' : 'Marcar como assistida'
                }}</AppButton
              >
            </div>
          </div>
          <p v-if="autoMarked === selectedLesson.id" class="auto-notice" role="status">
            Aula marcada como assistida.
            <button type="button" @click="undoAuto">Desfazer</button>
          </p>
          <div class="adjacent-lessons">
            <AppButton
              variant="ghost"
              size="sm"
              :disabled="!previous"
              @click="previous && select(previous)"
              ><ArrowLeft :size="16" aria-hidden="true" /> Aula anterior</AppButton
            ><AppButton
              :variant="watched.includes(selectedLesson.id) ? 'primary' : 'outline'"
              size="sm"
              :disabled="!next"
              @click="next && select(next)"
              >Próxima aula <ArrowRight :size="16" aria-hidden="true"
            /></AppButton>
          </div>
        </article>
        <aside class="module-lessons" aria-label="Aulas do módulo">
          <div class="playlist-heading">
            <span class="playlist-icon"
              ><component :is="icons[selectedModule.icon]" :size="19" aria-hidden="true"
            /></span>
            <div>
              <p>Módulo {{ selectedModule.number }}</p>
              <h3>{{ selectedModule.title }}</h3>
            </div>
          </div>
          <p class="playlist-count">
            {{ moduleDone }} de {{ selectedModule.lessons.length }} aulas assistidas
          </p>
          <div class="module-progress">
            <div
              class="module-bar"
              role="progressbar"
              :aria-valuenow="modulePct"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Progresso do módulo"
            >
              <span :style="{ width: modulePct + '%' }" />
            </div>
            <span>{{ modulePct }}%</span>
          </div>
          <ol>
            <li
              v-for="lesson in selectedModule.lessons"
              :key="lesson.id"
              class="playlist-item"
              :class="{ selected: lesson.id === selectedLesson.id }"
            >
              <button
                type="button"
                class="playlist-check"
                :class="{ on: watched.includes(lesson.id) }"
                :disabled="!lessonVideoSource(lesson.id, videoSources)"
                :aria-pressed="watched.includes(lesson.id)"
                :aria-label="`${watched.includes(lesson.id) ? 'Desmarcar' : 'Marcar como assistida'}: ${lesson.title}`"
                @click="toggleWatched(lesson.id)"
              >
                <Check v-if="watched.includes(lesson.id)" :size="12" :stroke-width="3" />
              </button>
              <button
                type="button"
                class="playlist-lesson"
                :aria-current="lesson.id === selectedLesson.id ? 'step' : undefined"
                @click="select(lesson)"
              >
                <span class="playlist-state"
                  ><Play v-if="lessonVideoSource(lesson.id, videoSources)" :size="15" /><span
                    v-else
                    >{{ lesson.id }}</span
                  ></span
                ><span class="playlist-title">
                  <strong>{{ lesson.title }}</strong>
                  <small>{{
                    lessonVideoSource(lesson.id, videoSources) ? `Aula ${lesson.id}` : 'Em breve'
                  }}</small>
                </span>
                <span v-if="lesson.id === selectedLesson.id" class="playlist-current"
                  >Aula atual</span
                >
              </button>
            </li>
          </ol>
        </aside>
      </div>
      <p v-if="sessionOnly" class="local-note" role="status">
        Seu progresso ficará disponível apenas nesta sessão.
      </p>
    </template>

    <template v-else>
      <p v-if="route.query.aula" class="availability-note" role="status">
        <Info :size="17" aria-hidden="true" /> Essa aula não está no catálogo. Escolha um dos
        módulos abaixo.
      </p>
      <div v-else-if="!available" class="availability-note">
        <BookOpen :size="18" aria-hidden="true" />
        <p>
          Os vídeos estão sendo preparados. Você já pode explorar os módulos e os assuntos de cada
          aula.
        </p>
      </div>
      <div class="overall-progress" role="status">
        <div
          class="ring"
          :style="{
            background: `conic-gradient(var(--azul-principal) ${progressPct * 3.6}deg, var(--ds-border) 0)`,
          }"
        >
          <span>{{ progressPct }}%</span>
        </div>
        <div>
          <strong>{{ doneCount }} de {{ TUTORIAL_LESSONS.length }} aulas assistidas</strong>
          <small
            >{{ available }} {{ available === 1 ? 'aula disponível' : 'aulas disponíveis' }} em
            vídeo.</small
          >
        </div>
      </div>
      <div v-if="resume" class="resume-strip">
        <div>
          <span>Continue de onde parou</span><strong>{{ resume.title }}</strong>
        </div>
        <AppButton variant="outline" size="sm" class="resume-button" @click="select(resume)"
          >Retomar <ArrowRight :size="15" aria-hidden="true"
        /></AppButton>
      </div>
      <div class="catalog-heading">
        <h3>Explore os módulos</h3>
        <span
          >{{ TUTORIAL_MODULES.length }} módulos <span aria-hidden="true">·</span>
          {{ TUTORIAL_LESSONS.length }} aulas</span
        >
      </div>
      <div class="module-grid">
        <TutorialModuleCard
          v-for="module in TUTORIAL_MODULES"
          :key="module.id"
          :module="module"
          :icon="icons[module.icon]"
          :available="publishedCount(module)"
          :watched="module.lessons.filter((lesson) => watched.includes(lesson.id)).length"
          @open="select($event.lessons[0])"
        />
      </div>
    </template>
  </section>
</template>

<style scoped>
.tutorial-library {
  min-width: 0;
}
.library-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 20px;
  margin: 28px 0 24px;
}
.lesson-toolbar {
  gap: 12px;
  margin: 20px 0;
}
.toolbar-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.toolbar-controls .tutorial-search,
.toolbar-controls .module-select {
  width: 280px;
}
.library-label {
  color: var(--ds-text-muted);
  font-size: 0.75rem;
  margin: 0 0 8px;
}
h2 {
  margin: 0;
  font-size: clamp(1.125rem, 2vw, 1.375rem);
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--ds-text);
}
.tutorial-search {
  position: relative;
  width: min(100%, 320px);
  min-width: 0;
}
.tutorial-search :deep(.form-group) {
  margin-bottom: 0;
}
.availability-note {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  border-radius: var(--ds-radius-md);
  padding: 16px 20px;
  font-size: 0.875rem;
  line-height: 1.65;
  background: var(--ds-surface-brand);
  color: var(--ds-text-secondary);
  margin-bottom: 28px;
}
.availability-note > svg {
  flex-shrink: 0;
  color: var(--azul-principal);
  margin-top: 3px;
}
.availability-note p {
  margin: 0;
}
.catalog-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.catalog-heading h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}
.catalog-heading > span,
.results-count {
  font-size: 0.8125rem;
  color: var(--ds-text-muted);
}
.module-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: 16px;
}
.resume-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border: 0;
  background: var(--ds-surface-brand);
  box-shadow: var(--ds-shadow-xs);
  color: var(--ds-text);
  border-radius: var(--ds-radius-xl, 18px);
  padding: 22px 24px;
  margin-bottom: 24px;
}
.resume-strip span {
  color: var(--ds-text-muted);
}
.resume-strip strong {
  font-size: 1.125rem !important;
}
.resume-strip :deep(.resume-button) {
  min-height: 44px;
  font-weight: 700;
}
.overall-progress {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  margin-bottom: 16px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl, 18px);
  background: linear-gradient(135deg, var(--ds-surface) 40%, var(--ds-surface-brand));
  box-shadow: var(--ds-shadow-xs);
}
.overall-progress .ring {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.overall-progress .ring span {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--ds-surface);
  font-size: 0.8125rem;
  font-weight: 700;
}
.overall-progress strong {
  display: block;
  font-size: 1rem;
}
.overall-progress small {
  color: var(--ds-text-muted);
  font-size: 0.8125rem;
}
.mark-button {
  min-height: 48px;
}
.mark-button.done {
  color: var(--ds-success-text);
  background: var(--ds-success-bg);
  border-color: var(--ds-success-border);
}
.auto-notice {
  margin: 0 20px 16px;
  padding: 10px 14px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-success-bg);
  color: var(--ds-success-text);
  font-size: 0.8125rem;
  font-weight: 500;
}
.auto-notice button {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
  margin-left: 8px;
}
.module-progress {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 20px 20px;
  color: var(--ds-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
}
.module-bar {
  flex: 1;
  height: 6px;
  border-radius: 99px;
  background: var(--ds-border);
  overflow: hidden;
}
.module-bar span {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: var(--azul-principal);
}
.playlist-item {
  display: flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
}
.playlist-item.selected {
  background: var(--ds-surface-brand);
  border-color: var(--ds-border-focus);
}
.playlist-item .playlist-lesson {
  flex: 1;
  min-width: 0;
}
.playlist-check {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  margin-left: 12px;
  border-radius: 50%;
  border: 2px solid var(--ds-text-subtle);
  background: transparent;
  color: var(--ds-surface);
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
}
.playlist-check.on {
  background: var(--azul-principal);
  border-color: var(--azul-principal);
}
.playlist-check:disabled {
  border-style: dashed;
  border-color: var(--ds-border);
  cursor: not-allowed;
}
.resume-strip > div {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.resume-strip span {
  font-size: 0.75rem;
  color: var(--ds-text-muted);
}
.resume-strip strong {
  font-size: 0.9375rem;
  font-weight: 500;
}
.lesson-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
  align-items: start;
}
.lesson-panel,
.module-lessons {
  overflow: hidden;
  min-width: 0;
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl, 18px);
}
.lesson-panel > :deep(.tutorial-video) {
  margin: 20px 20px 0;
}
.lesson-information {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  padding: 20px;
}
.lesson-copy {
  min-width: 0;
  flex: 1 1 260px;
}
.lesson-kicker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.75rem;
  color: var(--ds-text-muted);
  margin: 0 0 12px;
}
.lesson-information h3 {
  font-size: 1.25rem;
  line-height: 1.4;
  font-weight: 600;
  margin: 0 0 12px;
  color: var(--ds-text);
}
.lesson-summary {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.65;
  color: var(--ds-text-muted);
}
.lesson-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.lesson-number {
  font-size: 0.8125rem;
  color: var(--ds-text-muted);
}
.adjacent-lessons {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 16px 20px;
  border-top: 1px solid var(--ds-border-subtle);
}
.playlist-heading {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 24px 20px 12px;
}
.playlist-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
}
.playlist-heading p {
  margin: 0 0 4px;
  font-size: 0.6875rem;
  color: var(--ds-text-muted);
}
.playlist-heading h3 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.5;
}
.playlist-count {
  margin: 0;
  padding: 0 20px 20px;
  color: var(--ds-text-muted);
  font-size: 0.75rem;
}
ol {
  list-style: none;
  display: grid;
  gap: 8px;
  padding: 16px 20px 20px;
  margin: 0;
  border-top: 1px solid var(--ds-border-subtle);
}
.playlist-lesson {
  width: 100%;
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px;
  border-radius: var(--ds-radius-sm);
  border: 0;
  background: transparent;
  color: var(--ds-text-secondary);
  cursor: pointer;
  text-align: left;
  font-size: 0.8125rem;
  line-height: 1.5;
  transition: background 200ms;
}
.playlist-lesson:hover {
  background: var(--ds-surface-subtle);
}
.playlist-item.selected .playlist-lesson {
  color: var(--azul-principal);
}
.playlist-title {
  flex: 1;
  min-width: 0;
}
.playlist-title strong {
  display: block;
  color: var(--ds-text);
  font-weight: 600;
}
.playlist-current {
  color: var(--azul-principal);
  font-size: 0.6875rem;
  font-weight: 600;
  white-space: nowrap;
}
.playlist-state {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
  font-size: 0.75rem;
}
.playlist-item.selected .playlist-state {
  color: inherit;
}
.playlist-lesson small {
  display: block;
  font-size: 0.6875rem;
  color: var(--ds-text-muted);
  font-weight: 400;
  margin-top: 4px;
}
.local-note {
  margin: 16px 0 0;
  font-size: 0.75rem;
  color: var(--ds-text-muted);
  line-height: 1.6;
}
.search-popover {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  right: 0;
  width: min(420px, calc(100vw - 32px));
  max-width: calc(100vw - 32px);
  overflow: hidden;
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  box-shadow: var(--ds-shadow-md);
}
.search-popover .results-count {
  margin: 0;
  padding: 12px 16px 8px;
}
.search-results {
  max-height: min(320px, 45vh);
  overflow-y: auto;
  padding: 0 6px 6px;
}
.search-empty {
  padding: 8px 16px 16px;
  color: var(--ds-text-muted);
  font-size: 0.875rem;
  line-height: 1.5;
}
.search-result {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px;
  border: 0;
  border-radius: var(--ds-radius-sm);
  background: transparent;
  text-align: left;
  color: var(--ds-text-secondary);
  cursor: pointer;
}
.search-result:hover,
.search-result.active {
  background: var(--ds-surface-brand);
}
.lesson-index {
  font-size: 0.8125rem;
  color: var(--ds-text-muted);
}
.result-text {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 0;
}
.result-text strong {
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.4;
}
.result-text small {
  color: var(--ds-text-muted);
  font-size: 0.75rem;
}
.soon {
  font-size: 0.6875rem;
  color: var(--ds-text-muted);
  white-space: nowrap;
}
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 3px;
}
@media (min-width: 1025px) {
  .lesson-workspace {
    grid-template-columns: minmax(0, 2fr) minmax(270px, 1fr);
  }
}
@media (max-width: 520px) {
  .toolbar-controls {
    width: 100%;
    flex-wrap: wrap;
  }
  .toolbar-controls .tutorial-search,
  .toolbar-controls .module-select {
    width: 100%;
  }
  .library-toolbar {
    margin-top: 24px;
  }
  .resume-strip {
    align-items: flex-start;
  }
  .resume-strip :deep(button) {
    flex-shrink: 0;
  }
  .lesson-panel > :deep(.tutorial-video) {
    margin: 16px 16px 0;
  }
  .lesson-information {
    padding: 16px;
  }
  .playlist-current {
    display: none;
  }
  .soon {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .playlist-lesson {
    transition: none;
  }
}
</style>
