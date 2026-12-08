import { computed, ref, toValue, watch } from 'vue'
import { TUTORIAL_LESSONS } from './catalog'

const knownIds = new Set(TUTORIAL_LESSONS.map((lesson) => lesson.id))
export function useTutorialProgress(userId, storage = () => window.localStorage) {
  const watched = ref([])
  const lastLesson = ref(null)
  const sessionOnly = ref(false)
  const key = computed(() =>
    toValue(userId) ? `agenda:tutorials:v1:${encodeURIComponent(String(toValue(userId)))}` : null,
  )
  watch(
    key,
    (value) => {
      watched.value = []
      lastLesson.value = null
      sessionOnly.value = !value
      if (!value) return
      try {
        const saved = JSON.parse(storage().getItem(value) || '{}')
        watched.value = Array.isArray(saved.watched)
          ? [...new Set(saved.watched.filter((id) => knownIds.has(id)))]
          : []
        lastLesson.value = knownIds.has(saved.lastLesson) ? saved.lastLesson : null
      } catch {
        sessionOnly.value = true
      }
    },
    { immediate: true },
  )
  function persist() {
    if (!key.value) {
      sessionOnly.value = true
      return
    }
    try {
      storage().setItem(
        key.value,
        JSON.stringify({ watched: watched.value, lastLesson: lastLesson.value }),
      )
    } catch {
      sessionOnly.value = true
    }
  }
  function remember(id) {
    if (knownIds.has(id)) {
      lastLesson.value = id
      persist()
    }
  }
  function toggleWatched(id) {
    if (!knownIds.has(id)) return
    watched.value = watched.value.includes(id)
      ? watched.value.filter((item) => item !== id)
      : [...watched.value, id]
    persist()
  }
  function markWatched(id) {
    if (!knownIds.has(id) || watched.value.includes(id)) return false
    watched.value = [...watched.value, id]
    persist()
    return true
  }
  function unmarkWatched(id) {
    if (!watched.value.includes(id)) return
    watched.value = watched.value.filter((item) => item !== id)
    persist()
  }
  return { watched, lastLesson, sessionOnly, remember, toggleWatched, markWatched, unmarkWatched }
}
