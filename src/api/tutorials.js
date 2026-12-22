import apiClient from './index'

export async function getTutorialCatalog(signal) {
  return (await apiClient.get('/v2/tutorials', { signal, timeout: 15000 })).data.data
}

export async function getTutorialPlayback(lessonId, signal) {
  return (
    await apiClient.get(`/v2/tutorials/${encodeURIComponent(lessonId)}/playback`, {
      signal,
      timeout: 15000,
    })
  ).data.data
}
