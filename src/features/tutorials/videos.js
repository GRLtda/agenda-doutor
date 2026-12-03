// Paste a YouTube URL (or its 11-character video ID) beside the lesson number.
// Empty entries remain "Em breve". Do not paste iframe HTML or clinical/patient data.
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
export function youtubeWatchUrl(id) {
  return getYouTubeId(id) ? `https://www.youtube.com/watch?v=${getYouTubeId(id)}` : null
}
export function youtubeEmbedUrl(id) {
  const videoId = getYouTubeId(id)
  return videoId
    ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0&hl=pt-BR`
    : null
}
