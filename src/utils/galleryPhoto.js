// Regras das telas de enviar e ver foto da galeria (sem Vue, testadas em
// tests/uploads-photo-screens.spec.js). Documentação: docs/galeria-pacientes.md

// Tags sugeridas. O valor gravado é o id (minúsculo); a tela mostra o rótulo.
export const ANGLE_TAGS = [
  { id: 'frontal', label: 'Frontal' },
  { id: 'tres-quartos-esquerdo', label: '3/4 esq.' },
  { id: 'tres-quartos-direito', label: '3/4 dir.' },
  { id: 'perfil-esquerdo', label: 'Perfil esq.' },
  { id: 'perfil-direito', label: 'Perfil dir.' },
]
export const MOMENT_TAGS = [
  { id: 'antes', label: 'Antes' },
  { id: 'depois', label: 'Depois' },
  { id: 'retorno', label: 'Retorno' },
]
// Tags antigas do envio, para mostrar com o mesmo rótulo.
const LEGACY_LABELS = { 'lateral-esquerda': 'Lateral esq.', 'lateral-direita': 'Lateral dir.', boca: 'Boca', olhos: 'Olhos', nariz: 'Nariz', outro: 'Outro', lateral: 'Lateral' }
const LABELS = Object.fromEntries([...ANGLE_TAGS, ...MOMENT_TAGS].map((t) => [t.id, t.label]))
const ANGLE_IDS = new Set([...ANGLE_TAGS.map((t) => t.id), 'lateral-esquerda', 'lateral-direita', 'lateral'])

export function tagLabel(tag) {
  const id = String(tag || '').trim().toLowerCase()
  if (LABELS[id]) return LABELS[id]
  if (LEGACY_LABELS[id]) return LEGACY_LABELS[id]
  return id ? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ') : ''
}

/** Tag digitada pela pessoa: até 20 letras, gravada em minúsculas com hífen. */
export function normalizeCustomTag(value) {
  const label = String(value || '').trim().replace(/\s+/g, ' ').slice(0, 20)
  return label ? label.toLocaleLowerCase('pt-BR').replace(/\s/g, '-') : ''
}

/** Primeira tag de ângulo da foto, usada para sugerir fotos para comparar. */
export function angleTagOf(tags = []) {
  return (tags || []).map((t) => String(t).toLowerCase()).find((t) => ANGLE_IDS.has(t)) || null
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}

// ─── Pasta lembrada por paciente ──────────────────────────────────────────────
// Guardada neste aparelho. Ligado "Manter nesta pasta", o próximo envio da
// paciente já começa na pasta; desligado ou "Sem pasta", a lembrança some.
const KEY = (patientId) => `agenda:gallery-folder:${patientId}`

export function recallUploadFolder(patientId, storage = globalThis.localStorage) {
  if (!patientId || !storage) return ''
  try {
    return storage.getItem(KEY(patientId)) || ''
  } catch {
    return ''
  }
}

export function rememberUploadFolder(patientId, folderId, storage = globalThis.localStorage) {
  if (!patientId || !storage) return
  try {
    if (folderId) storage.setItem(KEY(patientId), folderId)
    else storage.removeItem(KEY(patientId))
  } catch {
    // Armazenamento cheio ou bloqueado: só não lembra a pasta.
  }
}

/** Arquivos já ordenados, separados pelo dia: [{ label: 'Hoje', files }]. */
export function daysOf(files = [], now = new Date()) {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const labelOf = (value) => {
    const date = new Date(value)
    if (date.toDateString() === now.toDateString()) return 'Hoje'
    if (date.toDateString() === yesterday.toDateString()) return 'Ontem'
    return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
  }
  const groups = new Map()
  for (const file of files) {
    const label = labelOf(file.createdAt)
    groups.set(label, [...(groups.get(label) || []), file])
  }
  return [...groups].map(([label, list]) => ({ label, files: list }))
}

/** Fotos de outro dia para comparar, do mesmo ângulo quando houver, da mais antiga para a mais nova. */
export function compareSuggestions(current, files = [], limit = 3) {
  if (!current) return []
  const day = (f) => new Date(f.createdAt).toDateString()
  const angle = angleTagOf(current.metadata?.tags)
  const others = files.filter((f) => f._id !== current._id && f.fileType !== 'pdf' && day(f) !== day(current))
  const same = angle ? others.filter((f) => angleTagOf(f.metadata?.tags) === angle) : []
  const pool = same.length ? same : others
  return [...pool].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).slice(0, limit)
}

/** "49 dias entre as fotos" para o modo comparar. */
export function daysBetween(a, b) {
  const ms = Math.abs(new Date(b) - new Date(a))
  const days = Math.round(ms / 86400000)
  return days === 1 ? '1 dia entre as fotos' : `${days} dias entre as fotos`
}
