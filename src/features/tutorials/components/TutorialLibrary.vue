<script setup>
import { computed, ref, watch } from 'vue'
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
  Search,
  ArrowLeft,
  ArrowRight,
  Play,
  Check,
  CheckCircle2,
  BookOpen,
  Info,
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { getTutorialCatalog } from '@/api/tutorials'
import emptyIllustration from '@/assets/illustrations/tutorials-empty.svg?raw'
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
const { watched, lastLesson, sessionOnly, remember, toggleWatched } = useTutorialProgress(
  () => props.userId,
)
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
const available = computed(
  () =>
    TUTORIAL_LESSONS.filter((lesson) => lessonVideoSource(lesson.id, videoSources.value)).length,
)
const canWatch = computed(() => !!lessonVideoSource(selectedLesson.value?.id, videoSources.value))
const resume = computed(() => TUTORIAL_LESSONS.find((lesson) => lesson.id === lastLesson.value))
const moduleOptions = TUTORIAL_MODULES.map((module) => ({
  value: module.id,
  label: `${String(module.number).padStart(2, '0')} · ${module.title}`,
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
function mark() {
  if (canWatch.value) toggleWatched(selectedLesson.value.id)
}
function publishedCount(module) {
  return module.lessons.filter((lesson) => lessonVideoSource(lesson.id, videoSources.value)).length
}
</script>

<template>
  <section class="tutorial-library" aria-label="Biblioteca de tutoriais">
    <div class="library-toolbar">
      <div>
        <p class="library-label">
          {{
            searching
              ? 'Busca no catálogo'
              : selectedLesson
                ? 'Seu próximo passo'
                : 'Um passo de cada vez'
          }}
        </p>
        <h2>
          {{
            searching
              ? 'Encontre sua aula'
              : selectedLesson
                ? 'Vamos aprender?'
                : 'O que você quer aprender hoje?'
          }}
        </h2>
      </div>
      <div class="tutorial-search">
        <FormInput
          v-model="query"
          name="tutorial-search"
          placeholder="Buscar por assunto..."
          :icon="Search"
          :input-attrs="{ 'aria-label': 'Buscar tutoriais', type: 'search', maxlength: 200 }"
        />
      </div>
    </div>

    <div v-if="catalogError" class="availability-note" role="alert">
      <p>{{ catalogError }}</p>
      <AppButton variant="outline" size="sm" @click="reload++">Tentar novamente</AppButton>
    </div>
    <div v-if="catalogLoading" role="status" aria-label="Carregando aulas">
      <AppSkeleton height="280px" width="100%" />
    </div>
    <div v-else-if="searching" class="search-results">
      <p class="results-count" role="status">
        {{ results.length }} {{ results.length === 1 ? 'aula encontrada' : 'aulas encontradas' }}
      </p>
      <AppEmptyState
        v-if="!results.length"
        title="Não encontramos essa aula"
        text="Tente outro assunto, como agenda, pacientes ou financeiro."
        ><template #illustration
          ><div
            class="empty-illustration"
            aria-hidden="true"
            v-html="emptyIllustration" /></template
      ></AppEmptyState>
      <AppButton v-if="!results.length" variant="ghost" @click="query = ''">Limpar busca</AppButton>
      <button
        v-for="lesson in results"
        :key="lesson.id"
        type="button"
        class="search-result"
        @click="select(lesson)"
      >
        <span class="lesson-index">{{ lesson.id }}</span
        ><span class="result-text"
          ><strong>{{ lesson.title }}</strong
          ><small>{{ lesson.moduleTitle }}</small></span
        ><span v-if="!lessonVideoSource(lesson.id, videoSources)" class="soon">Em breve</span
        ><ArrowRight :size="16" aria-hidden="true" />
      </button>
    </div>

    <template v-else-if="selectedLesson">
      <div class="lesson-navigation">
        <AppButton variant="ghost" size="sm" @click="back"
          ><ArrowLeft :size="16" aria-hidden="true" /> Todos os módulos</AppButton
        >
        <div class="module-select">
          <StyledSelect
            :model-value="selectedModule.id"
            :options="moduleOptions"
            aria-label="Escolher módulo"
            @update:model-value="selectModule"
          />
        </div>
      </div>
      <div class="lesson-workspace">
        <article class="lesson-panel">
          <TutorialVideoPlayer
            :key="selectedLesson.id"
            :video="lessonVideoSource(selectedLesson.id, videoSources) || ''"
            :title="selectedLesson.title"
          />
          <div class="lesson-information">
            <p class="lesson-kicker">
              Módulo {{ selectedModule.number }} <span aria-hidden="true">/</span>
              {{ selectedModule.title }}
            </p>
            <h3>{{ selectedLesson.title }}</h3>
            <p class="lesson-summary">{{ selectedModule.description }}</p>
            <div class="lesson-actions">
              <span class="lesson-number">Aula {{ selectedLesson.id }}</span
              ><AppButton
                variant="outline"
                size="sm"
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
          <div class="adjacent-lessons">
            <AppButton
              variant="ghost"
              size="sm"
              :disabled="!previous"
              @click="previous && select(previous)"
              ><ArrowLeft :size="16" aria-hidden="true" /> Aula anterior</AppButton
            ><AppButton variant="outline" size="sm" :disabled="!next" @click="next && select(next)"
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
          <p class="playlist-count">{{ selectedModule.lessons.length }} aulas neste módulo</p>
          <ol>
            <li v-for="lesson in selectedModule.lessons" :key="lesson.id">
              <button
                type="button"
                class="playlist-lesson"
                :class="{ selected: lesson.id === selectedLesson.id }"
                :aria-current="lesson.id === selectedLesson.id ? 'step' : undefined"
                @click="select(lesson)"
              >
                <span class="playlist-state"
                  ><CheckCircle2 v-if="watched.includes(lesson.id)" :size="17" /><Play
                    v-else-if="lessonVideoSource(lesson.id, videoSources)"
                    :size="16"
                  /><span v-else>{{ lesson.id }}</span></span
                ><span
                  >{{ lesson.title
                  }}<small v-if="!lessonVideoSource(lesson.id, videoSources)">Em breve</small></span
                >
              </button>
            </li>
          </ol>
        </aside>
      </div>
      <p v-if="sessionOnly" class="local-note" role="status">
        Seu progresso ficará disponível apenas nesta sessão.
      </p>
      <p v-else class="local-note">
        As aulas marcadas como assistidas ficam salvas neste navegador.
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
      <div v-if="resume" class="resume-strip">
        <div>
          <span>Continue de onde parou</span><strong>{{ resume.title }}</strong>
        </div>
        <AppButton variant="outline" size="sm" @click="select(resume)"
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
  width: min(100%, 320px);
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
  grid-template-columns: 1fr;
  gap: 16px;
}
.resume-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border: 1px solid var(--ds-border);
  background: var(--ds-surface);
  border-radius: var(--ds-radius-lg);
  padding: 20px;
  margin-bottom: 24px;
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
.lesson-navigation {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}
.module-select {
  width: min(100%, 320px);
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
.lesson-information {
  padding: 24px;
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
  margin: 0 0 24px;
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
  padding: 8px;
  margin: 0;
  border-top: 1px solid var(--ds-border-subtle);
}
.playlist-lesson {
  width: 100%;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 12px;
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
.playlist-lesson.selected {
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
  font-weight: 500;
}
.playlist-state {
  flex-shrink: 0;
  width: 24px;
  display: flex;
  justify-content: center;
  padding-top: 1px;
  color: var(--ds-text-muted);
  font-size: 0.75rem;
}
.selected .playlist-state {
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
.search-results {
  padding: 8px 0;
}
.search-result {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 20px 16px;
  border: 0;
  border-bottom: 1px solid var(--ds-border);
  background: transparent;
  text-align: left;
  color: var(--ds-text-secondary);
  cursor: pointer;
}
.search-result:hover {
  background: var(--ds-surface-subtle);
}
.lesson-index {
  font-size: 0.8125rem;
  color: var(--ds-text-muted);
}
.result-text {
  display: grid;
  gap: 6px;
  flex: 1;
  min-width: 0;
}
.result-text strong {
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.5;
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
.empty-illustration {
  width: 200px;
  max-width: 100%;
  margin: auto;
}
.empty-illustration :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}
.search-results :deep(.empty-state-title) {
  color: var(--ds-text);
}
.search-results :deep(.state-cell) {
  padding: 32px 16px;
}
.search-results :deep(.empty-state-text) {
  color: var(--ds-text-muted);
}
.search-results > :deep(.btn) {
  margin: auto;
}
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 3px;
}
@media (min-width: 768px) {
  .module-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1025px) {
  .module-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .lesson-workspace {
    grid-template-columns: minmax(0, 2fr) minmax(270px, 1fr);
  }
}
@media (max-width: 520px) {
  .tutorial-search,
  .module-select {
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
  .lesson-information {
    padding: 20px 16px;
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
