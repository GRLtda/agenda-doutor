// Espera do workflow. A tela tem meses, dias, horas e minutos; a API guarda um número e uma unidade só.
const FIELDS = ['months', 'days', 'hours', 'minutes']
const MINUTES = { months: 43200, days: 1440, hours: 60, minutes: 1 }

const withoutFields = config => Object.fromEntries(Object.entries(config || {}).filter(([key]) => !FIELDS.includes(key)))

// Campos juntos somam na menor unidade usada: 1 dia e 2 horas são 26 horas. Um mês junto de outro campo conta 30 dias.
export function waitToApi(config) {
  const used = FIELDS.filter(key => Number(config?.[key]) > 0)
  const rest = withoutFields(config)
  if (!used.length) return { ...rest, amount: Number(rest.amount) || 1, unit: rest.unit || 'days' }
  const unit = used.at(-1)
  return { ...rest, amount: used.reduce((sum, key) => sum + Number(config[key]) * MINUTES[key], 0) / MINUTES[unit], unit }
}

// Só o que a API executa aparece na tela; a semana, que não tem campo, vira dias.
export function waitFromApi(config) {
  const rest = withoutFields(config)
  const amount = Number(rest.amount) || 1
  if (rest.unit === 'weeks') return { ...rest, days: amount * 7 }
  return { ...rest, [FIELDS.includes(rest.unit) ? rest.unit : 'days']: amount }
}
