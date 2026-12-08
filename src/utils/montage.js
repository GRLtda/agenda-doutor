// Geometria da montagem (sem Vue). A prévia na tela e a imagem final usam as
// mesmas contas, então o que se vê é o que sai. Testes em
// tests/uploads-montage.spec.js. Documentação: docs/galeria-pacientes.md#criar-montagem

// Cada espaço ocupa colunas/linhas de uma grade: [coluna, linha, largura, altura].
export const MONTAGE_LAYOUTS = [
  { id: 'cols-2', name: 'Lado a lado', cols: 2, rows: 1, cells: [[0, 0, 1, 1], [1, 0, 1, 1]] },
  { id: 'rows-2', name: 'Uma sobre a outra', cols: 1, rows: 2, cells: [[0, 0, 1, 1], [0, 1, 1, 1]] },
  { id: 'cols-3', name: 'Três lado a lado', cols: 3, rows: 1, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1]] },
  { id: 'layout-1-2', name: 'Uma em cima, duas embaixo', cols: 2, rows: 2, cells: [[0, 0, 2, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
  { id: 'layout-2-1', name: 'Duas em cima, uma embaixo', cols: 2, rows: 2, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [0, 1, 2, 1]] },
  { id: 'grid-2x2', name: 'Grade de quatro', cols: 2, rows: 2, cells: [[0, 0, 1, 1], [1, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1]] },
]

export const MONTAGE_RATIOS = [
  { id: '1:1', name: 'Quadrado', width: 1080, height: 1080 },
  { id: '3:4', name: 'Retrato', width: 1080, height: 1440 },
  { id: '9:16', name: 'Stories', width: 1080, height: 1920 },
]

export const MONTAGE_GAP = 12

/** Layout inicial para N fotos: o primeiro com exatamente N espaços. */
export function layoutFor(count) {
  return MONTAGE_LAYOUTS.find((l) => l.cells.length === count) || MONTAGE_LAYOUTS.find((l) => l.cells.length >= count) || MONTAGE_LAYOUTS[0]
}

/** Retângulos dos espaços em pixels da imagem final. */
export function cellRects(layout, width, height, gap = MONTAGE_GAP) {
  const cw = (width - gap * (layout.cols - 1)) / layout.cols
  const ch = (height - gap * (layout.rows - 1)) / layout.rows
  return layout.cells.map(([c, r, cs, rs]) => ({
    x: c * (cw + gap),
    y: r * (ch + gap),
    w: cs * cw + (cs - 1) * gap,
    h: rs * ch + (rs - 1) * gap,
  }))
}

/**
 * Recorte da foto que cobre o espaço. `offsetX/offsetY` vão de -50 a 50
 * (0 = centro) e `scale` de 1 a 3.
 */
export function cropRect(imgW, imgH, cellW, cellH, offsetX = 0, offsetY = 0, scale = 1) {
  const cellRatio = cellW / cellH
  let sw = imgW / scale
  let sh = sw / cellRatio
  if (sh > imgH / scale) {
    sh = imgH / scale
    sw = sh * cellRatio
  }
  const slackX = imgW - sw
  const slackY = imgH - sh
  return {
    sx: clamp(slackX * (50 + offsetX) / 100, 0, slackX),
    sy: clamp(slackY * (50 + offsetY) / 100, 0, slackY),
    sw,
    sh,
  }
}

/** Estilo da foto dentro do espaço na prévia (porcentagens do espaço). */
export function previewImageStyle(imgW, imgH, crop) {
  return {
    width: `${(imgW / crop.sw) * 100}%`,
    height: `${(imgH / crop.sh) * 100}%`,
    left: `${(-crop.sx / crop.sw) * 100}%`,
    top: `${(-crop.sy / crop.sh) * 100}%`,
  }
}

/**
 * Novo deslocamento ao arrastar a foto `dx/dy` pixels num espaço que aparece
 * com `cellPxW/cellPxH` pixels na tela.
 */
export function panOffset(slot, cellW, cellH, cellPxW, dx, dy) {
  const crop = cropRect(slot.width, slot.height, cellW, cellH, slot.offsetX, slot.offsetY, slot.scale)
  const perPx = crop.sw / cellPxW
  const slackX = slot.width - crop.sw
  const slackY = slot.height - crop.sh
  const next = { offsetX: slot.offsetX, offsetY: slot.offsetY }
  if (slackX > 0) next.offsetX = clamp(slot.offsetX - ((dx * perPx) / slackX) * 100, -50, 50)
  if (slackY > 0) next.offsetY = clamp(slot.offsetY - ((dy * perPx) / slackY) * 100, -50, 50)
  return next
}

/** Legenda de cada foto: data e momento (Antes, Depois, Retorno). */
export function montageCaption(photo) {
  const date = photo?.createdAt ? new Date(photo.createdAt).toLocaleDateString('pt-BR') : ''
  const tags = photo?.tags || []
  const moment = ['antes', 'depois', 'retorno'].find((t) => tags.includes(t))
  const label = moment ? moment[0].toUpperCase() + moment.slice(1) : ''
  return [label, date].filter(Boolean).join(' · ')
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}
