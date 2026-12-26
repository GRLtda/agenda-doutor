// Regras do planejamento facial que não dependem da tela. Usadas na ficha (PatientPlanningTab, FacialMap) e no atendimento (FacialPlanningHofTab).

/** Produtos que se marcam no rosto. "start" é a quantidade do primeiro ponto e "tiny", o nome para espaço apertado. */
export const PRODUCTS = [
  { type: 'BOTULINUM_TOXIN', label: 'Toxina Botulínica', short: 'Toxina', tiny: 'Toxina', unit: 'UI', color: '#2563eb', start: 2 },
  { type: 'FILLER', label: 'Preenchimento', short: 'Preenchimento', tiny: 'Preench.', unit: 'ml', color: '#e11d48', start: 0.1 },
  { type: 'BIOSTIMULATOR', label: 'Bioestimulador', short: 'Bioestimulador', tiny: 'Bioest.', unit: 'ml', color: '#7c3aed', start: 0.5 },
  { type: 'BIOREMODELER', label: 'Biorremodelador', short: 'Biorremodelador', tiny: 'Biorrem.', unit: 'ml', color: '#0891b2', start: 0.2 },
  { type: 'SKINBOOSTER', label: 'Skinbooster', short: 'Skinbooster', tiny: 'Skinb.', unit: 'ml', color: '#16a34a', start: 0.1 },
]
const OTHER = { type: 'OTHER', label: 'Outro', short: 'Outro', unit: 'ml', color: '#64748b', start: 0.1 }
export const QUANTITIES = { UI: [1, 2, 2.5, 3, 5], ml: [0.1, 0.2, 0.3, 0.5, 1] }
export const productOf = (type) => PRODUCTS.find((item) => item.type === type) || OTHER

/** Soma por produto, só do que foi marcado. */
export function productTotals(points) {
  return [...PRODUCTS, OTHER].map((product) => {
    const own = points.filter((point) => productOf(point.procedureType) === product)
    const quantity = own.reduce((sum, point) => sum + Number(point.quantity || 0), 0)
    return { ...product, points: own.length, quantity: Number(quantity.toFixed(3)) }
  }).filter((item) => item.points)
}

/** Rosto usado no mapa: só o cadastro masculino usa o masculino. */
export function faceVariantFromGender(gender) {
  const text = String(gender || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return text.startsWith('masculino') || text === 'm' || text === 'male' ? 'MALE' : 'FEMALE'
}

/** Nome da região pela posição no mapa (0 a 100 nos dois eixos). */
export function inferRegion(x, y) {
  if (y < 24) return 'Frontal'
  if (y < 37 && x < 42) return 'Região periocular esquerda'
  if (y < 37 && x > 58) return 'Região periocular direita'
  if (y < 52 && x > 43 && x < 57) return 'Nariz'
  if (y < 57 && x < 42) return 'Malar esquerda'
  if (y < 57 && x > 58) return 'Malar direita'
  if (y < 68 && x > 38 && x < 62) return 'Lábios'
  if (y < 78) return 'Mandíbula'
  return 'Pescoço'
}

/** Ponto do mapa na tela, com o zoom em % (100 = tamanho normal). */
export function projectPoint(point, zoomPercent) {
  const zoom = zoomPercent / 100
  return { x: 50 + (Number(point.x) - 50) * zoom, y: 50 + (Number(point.y) - 50) * zoom }
}

/** Caminho inverso: posição do clique na tela para o mapa, sempre dentro de 0 a 100. */
export function clickToMap(event, rect, zoomPercent, pan) {
  const zoom = zoomPercent / 100
  const axis = (visible, moved) => Math.max(0, Math.min(100, 50 + (visible - 50 - moved) / zoom))
  return {
    x: axis(((event.clientX - rect.left) / rect.width) * 100, (pan.x / rect.width) * 100),
    y: axis(((event.clientY - rect.top) / rect.height) * 100, (pan.y / rect.height) * 100),
  }
}

export const formatQuantity = (value) => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export function planningProcedures(planning) {
  const labels = [...new Set((planning.points || []).map((point) => point.procedureLabel).filter(Boolean))]
  return labels.length ? labels.join(', ') : 'Sem pontos registrados'
}

export function planningProfessional(planning) {
  return (
    planning.author?.name ||
    planning.author?.fullName ||
    planning.points?.find((point) => point.professionalName)?.professionalName ||
    'Profissional não informado'
  )
}

export const planningPerson = (planning) => ({ _id: planning.author?._id || planning.author, name: planningProfessional(planning) })
