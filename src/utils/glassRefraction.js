/**
 * Mapa de refração do vidro: uma imagem em que o vermelho e o verde dizem de onde cada ponto
 * busca a luz (`feDisplacementMap`). O centro fica parado e a borda puxa o que está atrás.
 * Técnica do Liquid Glass UI (MIT, © 2026 Bilal Abdullah Gürşen), refeita aqui sem dependência.
 */

/** Distância (px) de um ponto até a borda do retângulo arredondado; negativa do lado de dentro. */
export function edgeDistance(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  const dx = Math.abs(x - width / 2) - (width / 2 - r)
  const dy = Math.abs(y - height / 2) - (height / 2 - r)
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
}

/** Quanto o ponto se desloca (0 a 1): nada no meio, cada vez mais perto da borda. */
export function bendAt(distance, band) {
  const t = Math.min(Math.max(1 + distance / band, 0), 1)
  return t * t * t
}

/** Só o Chromium dobra a imagem de trás. Nos outros (iPhone) o filtro inteiro cairia, então fica o vidro fosco. */
export const canRefract = () => typeof navigator !== 'undefined' && 'userAgentData' in navigator
  && !globalThis.matchMedia?.('(prefers-reduced-transparency: reduce)').matches

export function refractionMap(width, height, radius, band) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null
  const image = context.createImageData(width, height)
  const at = (x, y) => edgeDistance(x, y, width, height, radius)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const bend = bendAt(at(x + 0.5, y + 0.5), band)
      // A direção é a da borda mais próxima: a inclinação da distância.
      const nx = at(x + 1, y + 0.5) - at(x, y + 0.5)
      const ny = at(x + 0.5, y + 1) - at(x + 0.5, y)
      const i = (y * width + x) * 4
      image.data[i] = Math.round((0.5 - nx * bend * 0.5) * 255)
      image.data[i + 1] = Math.round((0.5 - ny * bend * 0.5) * 255)
      image.data[i + 2] = 128
      image.data[i + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL()
}
