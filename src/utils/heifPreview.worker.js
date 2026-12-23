import decode from 'heic-decode'

import { orientation } from 'exifr'

async function rotation(buffer) {
  const bytes = new TextDecoder('latin1').decode(buffer)
  if (bytes.includes('irot') || bytes.includes('imir')) return 1
  const offset = bytes.lastIndexOf('Exif\0\0')
  return await orientation(buffer).catch(() => null)
    || (offset >= 0 && await orientation(buffer.slice(offset + 6)).catch(() => null)) || 1
}

self.onmessage = async ({ data: file }) => {
  try {
    const buffer = await file.arrayBuffer()
    const images = await decode.all({ buffer: new Uint8Array(buffer) })
    try {
      const first = images[0]
      if (!first || first.width * first.height > 54000000) throw new Error()
      const { data, width, height } = await first.decode()
      const bitmap = await createImageBitmap(new ImageData(data, width, height))
      const ratio = Math.min(1, 2048 / Math.max(width, height))
      const code = await rotation(buffer)
      const w = Math.max(1, Math.round(width * ratio))
      const h = Math.max(1, Math.round(height * ratio))
      const canvas = code >= 5 ? new OffscreenCanvas(h, w) : new OffscreenCanvas(w, h)
      const ctx = canvas.getContext('2d')
      ctx.translate(canvas.width / 2, canvas.height / 2)
      if (code === 3) ctx.rotate(Math.PI)
      if ([5, 6, 7].includes(code)) ctx.rotate(Math.PI / 2)
      if (code === 8) ctx.rotate(-Math.PI / 2)
      ctx.scale([2, 7].includes(code) ? -1 : 1, [4, 5].includes(code) ? -1 : 1)
      ctx.drawImage(bitmap, -w / 2, -h / 2, w, h)
      bitmap.close()
      self.postMessage(await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 }))
    } finally {
      images.dispose()
    }
  } catch {
    self.postMessage(null)
  }
}
