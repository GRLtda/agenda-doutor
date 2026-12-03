import { TUTORIAL_LESSONS } from './catalog'

// Optional legacy YouTube fallback. Native availability comes from the authenticated API.
// Do not put signed URLs, storage credentials or clinical data in this file.
export const TUTORIAL_VIDEOS = {
  '01': '',
  '02': '',
  '03': '',
  '04': '',
  '05': '',
  '06': '',
  '07': '',
  '08': '',
  '09': '',
  10: '',
  11: '',
  12: '',
  13: '',
  14: '',
  15: '',
  16: '',
  17: '',
  18: '',
  19: '',
  20: '',
  21: '',
  22: '',
  23: '',
  25: '',
  26: '',
  27: '',
  28: '',
  29: '',
  30: '',
  31: '',
  32: '',
  33: '',
  34: '',
}

export function getYouTubeId(value) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(text)) return text
  try {
    const url = new URL(text)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const parts = url.pathname.split('/').filter(Boolean)
    let id = null
    if (url.hostname === 'youtu.be' && parts.length === 1) id = parts[0]
    if (
      [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'www.youtube-nocookie.com',
        'youtube-nocookie.com',
      ].includes(url.hostname)
    ) {
      if (url.pathname === '/watch') id = url.searchParams.get('v')
      else if (parts.length === 2 && ['embed', 'shorts', 'live'].includes(parts[0])) id = parts[1]
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null
  } catch {
    return null
  }
}

export function lessonVideoId(id, videos = TUTORIAL_VIDEOS) {
  return getYouTubeId(videos[id])
}
export function lessonVideoSource(id, videos = TUTORIAL_VIDEOS) {
  if (!TUTORIAL_LESSONS.some((lesson) => lesson.id === id)) return null
  const video = videos[id]
  if (video?.provider === 'native' && video.lessonId === id) return video
  return getYouTubeId(video) ? video : null
}

export function catalogVideos(data) {
  if (!Array.isArray(data?.lessons)) throw new Error('Invalid tutorial catalog')
  const result = {}
  for (const lesson of data.lessons) {
    if (lesson?.provider === 'native' && TUTORIAL_LESSONS.some((item) => item.id === lesson.id)) {
      result[lesson.id] = { provider: 'native', lessonId: lesson.id }
    }
  }
  return result
}

export function safePlaybackUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      ? url.href
      : null
  } catch {
    return null
  }
}
export function youtubeWatchUrl(id) {
  return getYouTubeId(id) ? `https://www.youtube.com/watch?v=${getYouTubeId(id)}` : null
}
export function youtubeEmbedUrl(id) {
  const videoId = getYouTubeId(id)
  return videoId
    ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0&hl=pt-BR`
    : null
}
