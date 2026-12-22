import { expect, it } from 'vitest'
import { IMAGE_ACCEPT, isSupportedPhoto, tooLargeHeif, MAX_IMAGE_BYTES, previewHeif } from '@/utils/imageUpload'

it('aceita HEIC e HEIF com tipo informado ou extensão quando o navegador omite o tipo', () => {
  for (const ext of ['heic', 'heif']) {
    expect(IMAGE_ACCEPT).toContain('.' + ext)
    for (const type of ['image/' + ext, '', 'application/octet-stream']) {
      const file = { name: 'foto.' + ext.toUpperCase(), type, size: MAX_IMAGE_BYTES }
      expect(isSupportedPhoto(file)).toBe(true)
      expect(tooLargeHeif(file)).toBe(false)
    }
  }
  expect(isSupportedPhoto({ name: 'foto.heic', type: 'application/pdf' })).toBe(false)
})

it('mantém o limite para HEIC sem bloquear a compressão existente de JPEG', async () => {
  const file = { name: 'foto.heic', type: 'image/heic', size: MAX_IMAGE_BYTES + 1 }
  expect(tooLargeHeif(file)).toBe(true)
  await expect(previewHeif(file)).rejects.toThrow('10 MB')
  expect(tooLargeHeif({ ...file, type: 'image/jpeg' })).toBe(false)
  expect(await previewHeif(file, () => true)).toBeNull()
})
