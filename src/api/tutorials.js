import apiClient from './index'

export async function getTutorialCatalog(signal) {
  return (await apiClient.get('/tutorials', { signal, timeout: 15000 })).data
}

export async function getTutorialPlayback(lessonId, signal) {
  return (
    await apiClient.get(`/tutorials/${encodeURIComponent(lessonId)}/playback`, {
      signal,
      timeout: 15000,
    })
  ).data
}
