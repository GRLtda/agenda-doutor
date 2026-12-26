// Financeiro inventado da prévia: quinze meses de uma clínica de estética, com dia fraco, dia forte, contas fixas, fornecedores e estorno.
// As respostas têm a forma da API e respeitam startDate/endDate, profissional, situação e página.
const midnight = (offset = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset) }
const iso = date => date.toLocaleDateString('sv')
const at = (date, hour, minutes = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minutes).toISOString()
// Sorteio fixo: a prévia mostra sempre os mesmos números no mesmo dia.
let seed = 20261
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const pick = list => list[Math.floor(chance() * list.length)]
const pickBy = (list, weight) => { let left = chance() * list.reduce((sum, item) => sum + item[weight], 0); return list.find(item => (left -= item[weight]) <= 0) || list[0] }

const SERVICES = [
  { id: 'pr0', name: 'Toxina botulínica', price: 98000, cost: 31000, weight: 9, category: 'k1' },
  { id: 'pr1', name: 'Preenchimento labial', price: 125000, cost: 52000, weight: 5, category: 'k1' },
  { id: 'pr2', name: 'Bioestimulador', price: 189000, cost: 97000, weight: 3, category: 'k1' },
  { id: 'pr3', name: 'Limpeza de pele', price: 18000, cost: 2600, weight: 14, category: 'k2' },
  { id: 'pr4', name: 'Peeling químico', price: 32000, cost: 5400, weight: 7, category: 'k2' },
  { id: 'pr5', name: 'Skinbooster', price: 78000, cost: 34000, weight: 4, category: 'k1' },
  { id: 'pr6', name: 'Microagulhamento', price: 45000, cost: 8900, weight: 6, category: 'k2' },
  { id: 'pr7', name: 'Avaliação facial', price: 15000, cost: 0, weight: 6, category: 'k3' },
]
const CATEGORIES = [
  ['k1', 'Injetáveis', 'REVENUE'], ['k2', 'Pele e rejuvenescimento', 'REVENUE'], ['k3', 'Consultas', 'REVENUE'], ['k4', 'Produtos', 'REVENUE'],
  ['d1', 'Equipe', 'EXPENSE'], ['d2', 'Fornecedores', 'EXPENSE'], ['d3', 'Aluguel', 'EXPENSE'], ['d4', 'Impostos', 'EXPENSE'], ['d5', 'Marketing', 'EXPENSE'], ['d6', 'Contas de consumo', 'EXPENSE'], ['d7', 'Manutenção', 'EXPENSE'],
].map(([_id, name, type]) => ({ _id, name, type, active: true, isDefault: true }))
const METHODS = [['PIX', 46], ['CARTAO_CREDITO', 32], ['CARTAO_DEBITO', 13], ['DINHEIRO', 7], ['TRANSFERENCIA', 2]].map(([method, weight]) => ({ method, weight }))
// Dia do mês, título, para quem, categoria, valor.
const FIXED = [
  [5, 'Aluguel da clínica', 'Imobiliária Boa Vista', 'd3', 540000], [6, 'Salário da recepção', 'Equipe', 'd1', 265000], [6, 'Repasse dos profissionais', 'Equipe', 'd1', 690000],
  [10, 'Toxina e preenchedores', 'Distribuidora Vitalis', 'd2', 486000], [12, 'Anúncios', 'Agência Norte', 'd5', 120000], [15, 'Energia', 'Companhia de Energia', 'd6', 61240],
  [16, 'Internet e telefone', 'Conecta', 'd6', 28990], [20, 'Simples Nacional', 'Receita Federal', 'd4', 318450], [22, 'Cânulas, agulhas e luvas', 'MedSul Suprimentos', 'd2', 174300], [28, 'Contabilidade', 'Prado Contábil', 'd4', 65000],
]

const accounts = []
const movements = []
let patients = []
let doctors = []
const add = account => { const item = { _id: `fc${accounts.length}`, status: 'OPEN', paidAmountCents: 0, remainingAmountCents: account.amountCents, profitSnapshots: [], ...account }; accounts.push(item); return item }
function settle(account, date, method, hour = 9) {
  Object.assign(account, { paidAmountCents: account.amountCents, remainingAmountCents: 0, status: 'PAID' })
  const movement = { _id: `fm${movements.length}`, account, type: account.type === 'RECEIVABLE' ? 'RECEIPT' : 'PAYMENT', method, amountCents: account.amountCents, settledAt: at(date, hour, Math.floor(chance() * 60)) }
  // Quase todo pagamento tem o comprovante guardado.
  if (account.type === 'PAYABLE' && date.getDate() % 3) movement.attachments = [{ name: `${account.title.toLowerCase()}.pdf` }]
  movements.push(movement)
  return movement
}
function sale(date, service = pickBy(SERVICES, 'weight')) {
  const person = pick(patients)
  const quantity = service.id === 'pr0' && chance() > .7 ? 2 : 1
  const amountCents = Math.round(service.price * quantity * (chance() > .8 ? .9 : 1))
  return add({
    type: 'RECEIVABLE', title: service.name, party: { type: 'PATIENT', patientId: person._id, name: person.name }, categoryId: service.category, amountCents,
    dueDate: at(date, 12), competenceDate: at(date, 12), doctorId: doctors[chance() > .38 ? 0 : 1]?._id, source: { type: 'APPOINTMENT' },
    profitSnapshots: [{ procedureId: service.id, name: service.name, quantity, revenueCents: amountCents, totalCostCents: service.cost * quantity }],
  })
}

export function buildFinance(people, team) {
  patients = people
  doctors = team
  const today = midnight()
  const first = new Date(today.getFullYear(), today.getMonth() - 15, 1)
  for (let date = first; date <= today; date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)) {
    const weekday = date.getDay()
    if (weekday) {
      // A clínica cresce aos poucos; quinta e sexta enchem, segunda é fraca, sábado é meio período.
      const growth = .72 + .3 * ((date - first) / (today - first))
      const visits = Math.round([0, 1.6, 2.6, 2.8, 4, 4.6, 2][weekday] * growth * (.35 + chance() * 1.25))
      for (let i = 0; i < visits; i += 1) settle(sale(date), date, pickBy(METHODS, 'weight').method, 9 + i * 2)
      if (chance() > .86) settle(add({ type: 'RECEIVABLE', title: 'Protetor solar e sérum', party: { type: 'OTHER', name: 'Venda na recepção' }, categoryId: 'k4', amountCents: 18990, dueDate: at(date, 12), competenceDate: at(date, 12), source: { type: 'MANUAL' } }), date, 'PIX', 17)
    }
    for (const [day, title, name, categoryId, value] of FIXED) {
      if (day !== date.getDate()) continue
      const amountCents = ['d1', 'd3', 'd5'].includes(categoryId) ? value : Math.round(value * (.82 + chance() * .36))
      settle(add({ type: 'PAYABLE', title, party: { type: 'SUPPLIER', name }, categoryId, amountCents, dueDate: at(date, 12), competenceDate: at(date, 12), source: { type: 'EXPENSE' } }), date, categoryId === 'd1' ? 'PIX' : 'BOLETO')
    }
    // Um estorno por mês, num domingo sem venda: a paciente desistiu e o dinheiro voltou.
    if (!weekday && date.getDate() > 14 && date.getDate() < 22) {
      const back = movements.findLast(({ type, account }) => type === 'RECEIPT' && account.amountCents < 90000)
      Object.assign(back.account, { paidAmountCents: 0, remainingAmountCents: 0, status: 'CANCELED' })
      movements.push({ ...back, _id: `fm${movements.length}`, type: 'REVERSAL', reversalOf: back._id, settledAt: at(date, 16, 20), notes: 'Desistiu do procedimento' })
    }
  }
  // Em aberto: vencidas, vence hoje, esta semana e mais para a frente.
  for (const [offset, service] of [[-12, 1], [-6, 4], [-2, 0], [0, 6], [1, 0], [3, 2], [4, 5], [6, 3], [11, 1], [19, 0]]) sale(midnight(offset), SERVICES[service])
  const partial = sale(midnight(-4), SERVICES[2])
  Object.assign(partial, { status: 'PARTIAL', paidAmountCents: 90000, remainingAmountCents: partial.amountCents - 90000 })
  movements.push({ _id: `fm${movements.length}`, account: partial, type: 'RECEIPT', method: 'PIX', amountCents: 90000, settledAt: at(midnight(-4), 11) })
  for (const [offset, title, name, categoryId, amountCents] of [[-3, 'Conserto do ar-condicionado', 'Clima Bom', 'd7', 48000], [2, 'Contabilidade', 'Prado Contábil', 'd4', 65000], [5, 'Lençóis descartáveis', 'MedSul Suprimentos', 'd2', 32780], [10, 'Aluguel da clínica', 'Imobiliária Boa Vista', 'd3', 540000]]) {
    add({ type: 'PAYABLE', title, party: { type: 'SUPPLIER', name }, categoryId, amountCents, dueDate: at(midnight(offset), 12), competenceDate: at(midnight(offset), 12), source: { type: 'EXPENSE' }, expectedPaymentMethod: 'BOLETO', ...(['d3', 'd4'].includes(categoryId) && { recurrence: { active: true } }), ...(categoryId === 'd7' && { notes: 'Trocar o filtro da sala 2. Garantia de 90 dias.' }) })
  }
}

const inside = (value, start, end) => { const day = iso(new Date(value)); return (!start || day >= start) && (!end || day <= end) }
const sum = (list, key) => list.reduce((total, item) => total + (item[key] || 0), 0)
const group = (list, keyOf) => { const found = new Map(); for (const item of list) { const key = keyOf(item); found.set(key, [...(found.get(key) || []), item]) } return [...found] }
const accountsOf = ({ startDate, endDate, professionalId }) => accounts.filter(a => a.status !== 'CANCELED' && inside(a.competenceDate, startDate, endDate) && (!professionalId || a.doctorId === professionalId))
const movementsOf = ({ startDate, endDate, professionalId }) => movements.filter(m => inside(m.settledAt, startDate, endDate) && (!professionalId || m.account.doctorId === professionalId))
const signed = m => (m.type === 'REVERSAL' ? -m.amountCents : m.amountCents)
const inflow = m => (m.account.type === 'RECEIVABLE' ? signed(m) : 0)
const outflow = m => (m.account.type === 'PAYABLE' ? signed(m) : 0)
const flow = list => ({ inCents: list.reduce((total, m) => total + inflow(m), 0), outCents: list.reduce((total, m) => total + outflow(m), 0) })
const byCategory = list => group(list, a => a.categoryId).map(([_id, items]) => ({ _id, amountCents: sum(items, 'amountCents'), count: items.length, category: CATEGORIES.find(c => c._id === _id) })).sort((a, b) => b.amountCents - a.amountCents)
const page = (list, { page = 1, limit = 20 }) => ({ items: list.slice((page - 1) * limit, page * limit), pagination: { page: +page, limit: +limit, total: list.length, pages: Math.ceil(list.length / limit) || 1 } })

function summary(params) {
  const list = accountsOf(params)
  const cash = movementsOf(params)
  const side = type => list.filter(a => a.type === type)
  const totals = items => ({ totalCents: sum(items, 'amountCents'), openCents: sum(items, 'remainingAmountCents'), count: items.length })
  const kind = type => sum(cash.filter(m => m.type === type), 'amountCents')
  const today = iso(new Date())
  const soon = iso(midnight(7))
  const count = (type, test) => side(type).filter(a => a.remainingAmountCents && test(iso(new Date(a.dueDate)))).length
  const procedures = side('RECEIVABLE').flatMap(a => a.profitSnapshots)
  const grossRevenueCents = sum(procedures, 'revenueCents')
  const costCents = sum(procedures, 'totalCostCents')
  return {
    receivable: { ...totals(side('RECEIVABLE')), receivedCents: sum(side('RECEIVABLE'), 'paidAmountCents') },
    payable: { ...totals(side('PAYABLE')), paidCents: sum(side('PAYABLE'), 'paidAmountCents') },
    cash: {
      receivedCents: kind('RECEIPT'), paidCents: kind('PAYMENT'), reversalsCents: kind('REVERSAL'), balanceCents: flow(cash).inCents - flow(cash).outCents,
      daily: group(cash, m => iso(new Date(m.settledAt))).map(([date, items]) => ({ date, ...flow(items) })).sort((a, b) => a.date.localeCompare(b.date)),
      byMethod: group(cash, m => m.method).map(([method, items]) => ({ method, ...flow(items) })).sort((a, b) => b.inCents - a.inCents),
    },
    profit: { grossRevenueCents, costCents, grossProfitCents: grossRevenueCents - costCents, marginPercent: grossRevenueCents ? Math.round((1 - costCents / grossRevenueCents) * 10000) / 100 : 0 },
    alerts: { overdueReceivables: count('RECEIVABLE', d => d < today), overduePayables: count('PAYABLE', d => d < today), next7DaysReceivables: count('RECEIVABLE', d => d >= today && d <= soon), next7DaysPayables: count('PAYABLE', d => d >= today && d <= soon) },
    revenueByCategory: byCategory(side('RECEIVABLE')), expenseByCategory: byCategory(side('PAYABLE')),
  }
}
const soldIn = params => accountsOf(params).filter(a => a.type === 'RECEIVABLE' && a.profitSnapshots.length)
function profitability(params) {
  return { procedimentos: group(soldIn(params).flatMap(a => a.profitSnapshots), s => s.name).map(([name, items]) => {
    const revenueCents = sum(items, 'revenueCents')
    const costCents = sum(items, 'totalCostCents')
    return { _id: { procedureId: items[0].procedureId, name }, revenueCents, costCents, grossProfitCents: revenueCents - costCents, quantity: sum(items, 'quantity'), count: items.length, marginPercent: Math.round((1 - costCents / revenueCents) * 10000) / 100 }
  }).sort((a, b) => b.grossProfitCents - a.grossProfitCents) }
}
function analysis(params) {
  const sold = soldIn(params)
  const total = sum(sold, 'amountCents') / 100
  return {
    revenueSummary: { totalRevenue: total },
    revenueByProcedure: group(sold, a => a.title).map(([_id, items]) => ({ _id, totalRevenue: sum(items, 'amountCents') / 100, count: items.length })).sort((a, b) => b.totalRevenue - a.totalRevenue),
    topClients: group(sold, a => a.party.patientId).map(([_id, items]) => ({ _id, name: items[0].party.name, totalRevenue: sum(items, 'amountCents') / 100, proceduresCount: items.length })).sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 5),
    kpi: { averageTicket: sold.length ? total / Math.ceil(sold.length * .86) : 0, proceduresCount: sold.length, appointmentsCount: Math.ceil(sold.length * .86) },
    comparison: { current: total, previous: total }, dailyRevenue: [], previousDailyRevenue: [], hoursRevenue: [], previousHoursRevenue: [], monthlyRevenue: [],
  }
}
const present = a => ({ ...a, categoryId: CATEGORIES.find(c => c._id === a.categoryId) })
function accountList({ type, status, dueStart, dueEnd, search = '', professionalId, categoryId, sort = 'dueDate', ...paging } = {}) {
  const today = iso(new Date())
  const found = accounts.filter(a => {
    const isLate = iso(new Date(a.dueDate)) < today
    return (!type || a.type === type) && inside(a.dueDate, dueStart, dueEnd) && (!professionalId || a.doctorId === professionalId) && (!categoryId || a.categoryId === categoryId)
      && (!search || `${a.title} ${a.party.name}`.toLowerCase().includes(search.toLowerCase()))
      && (!status || (status === 'OVERDUE' ? isLate && a.remainingAmountCents > 0 && a.status !== 'CANCELED' : status === 'OPEN' ? !isLate && a.remainingAmountCents > 0 && a.status === 'OPEN' : a.status === status))
  })
  const key = sort.replace('-', '')
  found.sort((a, b) => (a[key] < b[key] ? -1 : 1) * (sort.startsWith('-') ? -1 : 1))
  const open = found.filter(a => a.status !== 'CANCELED')
  const { items, pagination } = page(found, paging)
  const late = open.filter(a => iso(new Date(a.dueDate)) < today)
  return { contas: items.map(present), pagination, totals: { totalCents: sum(open, 'amountCents'), openCents: sum(open, 'remainingAmountCents'), overdueCents: sum(late, 'remainingAmountCents'), dueTodayCents: sum(open.filter(a => iso(new Date(a.dueDate)) === today), 'remainingAmountCents') } }
}
const presentMovement = ({ account, ...m }) => ({ createdAt: m.settledAt, ...m, accountType: account.type, accountId: accounts.includes(account) ? { _id: account._id, title: account.title, type: account.type, status: account.status, party: account.party, amountCents: account.amountCents } : null })
function cashList(params = {}) {
  const { items, pagination } = page(movementsOf(params).sort((a, b) => b.settledAt.localeCompare(a.settledAt)), params)
  return { movimentos: items.map(presentMovement), pagination }
}

export const financeRoutes = [
  [/\/financeiro\/resumo$/, (url, params = {}) => summary(params)],
  [/\/financeiro\/lucratividade\/procedimentos$/, (url, params = {}) => profitability(params)],
  [/\/financeiro\/analise$/, (url, params = {}) => analysis(params)],
  [/\/financeiro\/caixa$/, (url, params) => cashList(params)],
  [/\/financeiro\/categorias$/, (url, { type } = {}) => ({ categorias: CATEGORIES.filter(c => !type || c.type === type) })],
  [/\/financeiro\/contas$/, (url, params) => accountList(params)],
  [/\/financeiro\/contas\/fc\d+$/, url => { const account = accounts.find(a => url.endsWith(`/${a._id}`)); return { conta: present(account), baixas: movements.filter(m => m.account === account).map(presentMovement) } }],
]

/** O que a pessoa muda na prévia vale enquanto a página estiver aberta. Devolve undefined quando não é com o Financeiro. */
export function financeWrite(path, method, data) {
  if (!path.includes('/financeiro/')) return undefined
  const [, area, id, extra] = path.match(/\/financeiro\/([\w-]+)(?:\/(\w+))?(?:\/(\w+))?$/) || []
  const movement = area === 'baixas' && movements.find(m => m._id === id)
  if (movement && extra === 'comprovante') {
    if (method === 'post') { movement.attachments = [{ name: data.get('file').name }]; return { attachment: movement.attachments[0] } }
    return { signedUrl: URL.createObjectURL(new Blob(['Comprovante inventado da prévia.'], { type: 'text/plain;charset=utf-8' })) }
  }
  if (!method || method === 'get') return undefined
  const body = typeof data === 'string' ? JSON.parse(data) : data || {}
  const recount = account => {
    account.paidAmountCents = sum(movements.filter(m => m.account === account && m.type !== 'REVERSAL'), 'amountCents') - sum(movements.filter(m => m.account === account && m.type === 'REVERSAL'), 'amountCents')
    account.remainingAmountCents = account.amountCents - account.paidAmountCents
    account.status = account.remainingAmountCents <= 0 ? 'PAID' : account.paidAmountCents ? 'PARTIAL' : 'OPEN'
    return present(account)
  }
  const reverse = target => { const back = { ...target, _id: `fm${movements.length}`, type: 'REVERSAL', reversalOf: target._id, attachments: [], settledAt: new Date().toISOString(), createdAt: new Date().toISOString(), notes: body.notes }; movements.push(back); return back }
  if (movement && method === 'delete') { const back = reverse(movement); return { account: recount(movement.account), reversal: presentMovement(back) } }
  if (area === 'categorias') {
    if (method === 'post') { const categoria = { _id: `kn${CATEGORIES.length}`, active: true, ...body }; CATEGORIES.push(categoria); return { categoria } }
    const categoria = CATEGORIES.find(c => c._id === id)
    if (method === 'patch') return { categoria: Object.assign(categoria, body) }
    CATEGORIES.splice(CATEGORIES.indexOf(categoria), 1)
    return { deleted: true }
  }
  const dates = Object.fromEntries(['dueDate', 'competenceDate'].filter(key => body[key]).map(key => [key, new Date(`${body[key].slice(0, 10)}T12:00:00`).toISOString()]))
  if (area === 'contas' && method === 'post' && !id) {
    const { recurrence, ...rest } = body
    const party = { ...body.party, name: body.party?.name || patients.find(p => p._id === body.party?.patientId)?.name }
    return { conta: present(add({ ...rest, ...dates, party, ...(recurrence?.enabled && { recurrence: { active: true } }) })) }
  }
  const account = accounts.find(a => a._id === id)
  if (!account) return undefined
  if (method === 'post' && extra === 'baixas') {
    const made = { _id: `fm${movements.length}`, account, type: account.type === 'RECEIVABLE' ? 'RECEIPT' : 'PAYMENT', method: body.method, amountCents: body.amountCents, notes: body.notes, settledAt: new Date(`${body.settledAt}T12:00:00`).toISOString(), createdAt: new Date().toISOString() }
    movements.push(made)
    return { account: recount(account), settlement: presentMovement(made) }
  }
  if (method === 'patch') {
    const { scope, status, ...rest } = body
    Object.assign(account, rest, dates)
    if (status === 'CANCELED') { account.status = 'CANCELED'; return { conta: present(account) } }
    return { conta: recount(account) }
  }
  movements.filter(m => m.account === account && m.type !== 'REVERSAL' && !movements.some(other => other.reversalOf === m._id)).forEach(reverse)
  accounts.splice(accounts.indexOf(account), 1)
  return { deleted: true, keptPaidCount: 0 }
}
