// Configurações inventadas da prévia: endereços, equipe, convites, cargos, modelos e histórico, na forma da API.
// Outros estados: sessionStorage.configuracoes = 'vazio' ou 'erro' no console, e recarregar.
import { ALL_PERMISSION_KEYS, PERMISSION_ENTRIES } from '@/permissions/catalog'

const at = (day, hour = 10, minutes = 0) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, minutes, 0, 0); return d.toISOString() }
let next = 100
const newId = prefix => `${prefix}${next++}`

let units = [
  { _id: 'un1', name: 'Unidade Boa Viagem', isDefault: true, address: { cep: '50000000', street: 'Avenida das Palmeiras', number: '1200', complement: 'Sala 504', district: 'Boa Viagem', city: 'Recife', state: 'PE' } },
  { _id: 'un2', name: 'Consultório Centro', isDefault: false, address: { cep: '50010000', street: 'Rua do Sol', number: '88', complement: '', district: 'Santo Antônio', city: 'Recife', state: 'PE' } },
  { _id: 'un3', name: 'Espaço Saúde e Bem-Estar Olinda, atendimento às quintas', isDefault: false, address: { cep: '53000000', street: 'Rua Coronel Joaquim Cavalcanti de Albuquerque', number: 's/n', complement: 'Galeria Mar Azul, loja 12', district: 'Casa Caiada', city: 'Olinda', state: 'PE' } },
]

const pick = test => PERMISSION_ENTRIES.filter(test).map(({ key }) => ({ key, scope: 'all' }))
const roles = [
  { _id: 'ro1', name: 'Proprietário', baseRole: 'owner', isSystem: true, isProtected: true, description: '', permissions: ALL_PERMISSION_KEYS.map(key => ({ key, scope: 'all' })) },
  { _id: 'ro2', name: 'Gerente', baseRole: 'gerente', isSystem: true, description: 'Cuida da clínica e da equipe.', permissions: pick(({ key, module }) => module !== 'assinatura' && key !== 'atendimentos.iniciar') },
  { _id: 'ro3', name: 'Médico(a)', baseRole: 'medico', isSystem: true, description: 'Atende e acompanha os próprios pacientes.', permissions: PERMISSION_ENTRIES.filter(({ module }) => ['resumo', 'agenda', 'atendimentos', 'pacientes', 'prontuarios', 'anamneses', 'termos', 'galeria', 'planejamento_facial', 'orcamentos', 'procedimentos'].includes(module)).map(({ key, scoped }) => ({ key, scope: scoped ? 'own' : 'all' })) },
  { _id: 'ro4', name: 'Recepcionista', baseRole: 'recepcionista', isSystem: true, description: 'Agenda, confirma e recebe os pacientes.', permissions: pick(({ module, action }) => ['resumo', 'agenda', 'chat'].includes(module) || (['atendimentos', 'pacientes', 'anamneses', 'termos', 'orcamentos', 'procedimentos'].includes(module) && ['view', 'create'].includes(action))) },
  { _id: 'ro5', name: 'Recepção e caixa', baseRole: 'recepcionista', isSystem: false, description: 'Recepção que também lança pagamentos.', permissions: pick(({ module, action }) => ['resumo', 'agenda', 'financeiro'].includes(module) || (module === 'anamneses' && action !== 'view')) },
].map(role => ({ key: role._id, systemKey: role.isSystem ? role.baseRole : null, isProtected: false, revision: 1, updatedAt: at(-20), ...role }))

let team = [
  { _id: 'u3', name: 'Dr. Carlos Mendes', email: 'carlos@exemplo.test', phone: '81900001003', role: 'medico', roleId: 'ro3' },
  { _id: 'u4', name: 'Dra. Paula Freire', email: 'paula@exemplo.test', phone: '81900001004', role: 'medico', roleId: 'ro3' },
  { _id: 'u5', name: 'Marina Tavares', email: 'marina.tavares@exemplo.test', phone: '81900001005', role: 'gerente', roleId: 'ro2' },
  { _id: 'u6', name: 'João Pedro Albuquerque de Vasconcelos', email: 'joaopedro.vasconcelos@exemplo.test', phone: '', role: 'recepcionista', roleId: 'ro5' },
  { _id: 'u7', name: 'Sílvia Ramos', email: 'silvia@exemplo.test', phone: '81900001007', role: 'recepcionista', roleId: 'ro4' },
]
let invites = [
  { _id: 'iv1', email: 'nova.recepcao@exemplo.test', role: 'recepcionista', status: 'pending', createdAt: at(-2), tokenExpires: at(5), token: 'previa-1' },
  { _id: 'iv2', email: 'dra.lucia@exemplo.test', role: 'medico', status: 'pending', createdAt: at(-12), tokenExpires: at(-5), token: 'previa-2' },
  { _id: 'iv3', email: 'fernando@exemplo.test', role: 'gerente', status: 'declined', createdAt: at(-9) },
]
const withCount = role => ({ ...role, memberCount: role.isProtected ? 1 : team.filter(({ roleId }) => roleId === role._id).length })
const memberOf = person => {
  const role = roles.find(({ _id }) => _id === person.roleId)
  return { ...person, isActive: true, isSelf: false, baseRole: role.baseRole, role: { id: role._id, key: role.key, name: role.name, isSystem: role.isSystem }, overrides: { grant: [], deny: [] }, unitIds: [], canManage: true, effective: { permissionsVersion: 'v', permissions: role.permissions.map(({ key }) => key), permissionScopes: Object.fromEntries(role.permissions.map(({ key, scope }) => [key, scope])), isOwner: false, role: { id: role._id, name: role.name } } }
}

const ACTIVITY = [
  [0, 9, 42, 'APPOINTMENT_UPDATE', 'Agendamento atualizado', 'atualizou o agendamento de Carla Nunes.', 'Appointment', 'u7', [['Situação', 'Agendado', 'Confirmado'], ['Horário', '14:00', '15:30']]],
  [0, 9, 10, 'PATIENT_CREATE', 'Paciente criado', 'cadastrou o paciente Samuel Castilho.', 'Patient', 'u7'],
  [0, 8, 31, 'LOTE_CREATE', 'Lote criado', 'registrou a entrada de 12 unidades de Toxina botulínica 100U.', 'Lote', 'u5'],
  [-1, 18, 5, 'CLINIC_UPDATE', 'Clínica atualizada', 'mudou o horário de funcionamento.', 'Clinic', 'me', [['Sábado', 'Fechado', '08:00 às 13:00']]],
  [-1, 16, 48, 'APPOINTMENT_DELETE', 'Agendamento excluído', 'excluiu o agendamento de Tiago Reis.', 'Appointment', 'u3'],
  [-1, 11, 20, 'EMPLOYEE_LEAVE', 'Saiu da equipe', 'saiu da clínica.', 'User', 'ux'],
  [-4, 15, 2, 'NOTE_UPDATE', 'Anotação atualizada', 'mudou uma anotação de Renata Lima.', 'Patient', 'u4', [['Texto', 'Prefere horário pela manhã.', 'Prefere horário pela manhã. Pediu para avisar um dia antes, sempre pelo WhatsApp, e para não marcar nas quartas porque tem compromisso fixo com os filhos.', true]]],
  [-4, 10, 15, 'PROCEDIMENTO_UPDATE', 'Kit atualizado', 'mudou os produtos do kit Preenchimento labial.', 'KitProcedimento', 'u5', [['Observação', null, 'Usar cânula 25G']]],
]
const people = () => [{ _id: 'me', name: 'Ana Souza' }, ...team, { _id: 'ux', name: 'Débora Lins', isFormer: true }]
const logs = Array.from({ length: 46 }, (_, i) => {
  const [day, hour, minutes, action, title, text, entity, userId, changes = []] = ACTIVITY[i % ACTIVITY.length]
  const user = people().find(({ _id }) => _id === userId)
  return { _id: `lg${i}`, action, title, description: `${user.name} ${text}`, entity, user: { _id: user._id, name: user.name, photoUrl: null, isFormer: Boolean(user.isFormer) }, createdAt: at(day - Math.floor(i / ACTIVITY.length) * 6, hour, minutes), displayChanges: changes.map(([field, oldValue, newValue, isLongText = false]) => ({ field, oldValue, newValue, isLongText })) }
})
const ENTITIES = [['Appointment', 'Agendamentos'], ['Patient', 'Pacientes'], ['User', 'Equipe'], ['Clinic', 'Clínica'], ['Lote', 'Lotes do estoque'], ['KitProcedimento', 'Kits']].map(([value, label]) => ({ value, label }))

const templates = {
  'anamnesis-templates': [['Anamnese facial', 14], ['Pele e hábitos', 9], ['Avaliação inicial', 22], ['Gestantes e lactantes', 1], ['Retorno de preenchimento', 6]].map(([name, questionCount], i) => ({ _id: `t${i}`, name, questionCount, createdAt: at(-90 + i), updatedAt: at(-i * 9) })),
  'consent-term-templates': [['Termo de toxina botulínica', true], ['Termo de preenchimento com ácido hialurônico', true], ['Uso de imagem', true], ['Termo de bioestimulador (versão antiga)', false]].map(([name, isActive], i) => ({ _id: `ct${i}`, name, isActive, content: '<p>Declaro que recebi as orientações sobre o procedimento.</p>', createdAt: at(-120 + i * 8), updatedAt: at(i === 2 ? -104 : -i * 12) })),
}

/** Devolve a resposta, ou null quando a rota não é de Configurações. */
export function settingsRoutes(path, method, params = {}, data, clinic, questions) {
  const mine = /\/v2\/(units|employees|permissions|audit|auth\/me|clinics|anamnesis-templates|consent-term-templates)(\/|$)/.exec(path)?.[1]
  if (!mine) return null
  const body = typeof data === 'string' ? JSON.parse(data || '{}') : {}
  const mode = sessionStorage.getItem('configuracoes')
  const id = path.split('/').pop()
  if (mode === 'erro' && method === 'get' && mine !== 'auth/me') throw new Error('Sem resposta (prévia)')

  if (mine === 'auth/me') return { id: 'me', _id: 'me', name: 'Ana Souza', email: 'ana@exemplo.test', role: 'owner', clinic, isOwner: true, permissions: ALL_PERMISSION_KEYS, permissionScopes: {}, permissionsVersion: 'v' }
  if (mine === 'clinics') {
    if (path.endsWith('/logo')) return { signedUrl: '/fotos/frente0.jpg' }
    if (method === 'patch') Object.assign(clinic, body)
    return { clinic, ...clinic }
  }
  if (mine === 'units') {
    if (method === 'get') return { units: mode === 'vazio' ? [] : units, legacyAddress: null, unit: units.find(({ _id }) => _id === id) }
    if (method === 'delete') { units = units.filter(({ _id }) => _id !== id); return {} }
    if (body.isDefault) units.forEach(unit => { unit.isDefault = false })
    const unit = units.find(({ _id }) => _id === id)
    if (unit) return { unit: Object.assign(unit, body) }
    units.push({ ...body, _id: newId('un') })
    return { unit: units.at(-1) }
  }
  if (mine === 'employees') {
    if (path.endsWith('/plan-limits')) { const doctors = team.filter(({ role }) => role === 'medico').length; const pending = invites.filter(({ role, status }) => role === 'medico' && status === 'pending').length; return { planLimits: { includedDoctors: 5, currentDoctors: doctors, pendingInvites: pending, availableSlots: 4 - doctors - pending } } }
    if (path.endsWith('/former-professionals')) return { professionals: [] }
    if (path.includes('/invitations')) {
      if (method === 'delete') { invites = invites.filter(({ _id }) => _id !== id); return {} }
      const old = invites.find(({ _id }) => path.includes(`/${_id}/`))
      const fresh = { status: 'pending', createdAt: at(0), tokenExpires: at(7), token: newId('previa-') }
      if (old) Object.assign(old, fresh)
      else invites.unshift({ _id: newId('iv'), email: body.email, role: body.role || roles.find(({ _id }) => _id === body.roleId)?.baseRole, ...fresh })
      return { invitationToken: fresh.token }
    }
    if (method === 'delete') { team = team.filter(({ _id }) => _id !== id); return { futureAppointments: 2 } }
    return { activeEmployees: mode === 'vazio' ? [] : team, pendingInvitations: mode === 'vazio' ? [] : invites.filter(({ status }) => status === 'pending'), declinedInvitations: mode === 'vazio' ? [] : invites.filter(({ status }) => status === 'declined'), pagination: { page: 1, pages: 1 } }
  }
  if (mine === 'permissions') {
    if (path.endsWith('/me')) return { permissionsVersion: 'v', permissions: ALL_PERMISSION_KEYS, permissionScopes: {}, isOwner: true }
    if (path.includes('/members')) {
      const person = team.find(({ _id }) => path.includes(`/${_id}`))
      if (!person) return team.map(memberOf)
      const role = roles.find(({ _id }) => _id === body.roleId)
      if (role) Object.assign(person, { roleId: role._id, role: role.baseRole })
      return memberOf(person)
    }
    const role = roles.find(({ _id }) => path.includes(`/${_id}`))
    if (method === 'delete') { roles.splice(roles.indexOf(role), 1); const moved = team.filter(({ roleId }) => roleId === role._id); moved.forEach(person => { person.roleId = body.reassignToRoleId }); return { reassigned: moved.length } }
    if (method === 'put') return withCount(Object.assign(role, body, { revision: role.revision + 1 }))
    if (method === 'post') { roles.push({ ...(role || { baseRole: 'recepcionista', description: '' }), ...body, _id: newId('ro'), isSystem: false, systemKey: null, isProtected: false, revision: 1 }); return withCount(roles.at(-1)) }
    return role ? withCount(role) : mode === 'vazio' ? [] : roles.map(withCount)
  }
  if (mine === 'audit') {
    if (path.endsWith('/members')) return { members: people().map(({ _id, name, isFormer = false }) => ({ _id, name, photoUrl: null, isFormer })) }
    const { page = 1, limit = 20, userId, entity } = params
    const found = mode === 'vazio' ? [] : logs.filter(log => (!userId || log.user._id === userId) && (!entity || log.entity === entity))
    return { logs: found.slice((page - 1) * limit, page * limit), displayOptions: { entities: ENTITIES }, pagination: { page, limit, total: found.length, pages: Math.max(1, Math.ceil(found.length / limit)) } }
  }
  const list = templates[mine]
  const template = list.find(({ _id }) => path.includes(`/${_id}`))
  if (method === 'delete') { list.splice(list.indexOf(template), 1); return {} }
  if (method === 'get' && !template) return { templates: mode === 'vazio' ? [] : list.map(item => ({ ...item, questions })) }
  if (template) return { template: Object.assign(template, method === 'get' ? {} : { ...body, updatedAt: at(0) }, mine[0] === 'a' ? { questions } : {}) }
  list.push({ isActive: true, questionCount: body.questions?.length || 0, ...body, _id: newId('t'), createdAt: at(0), updatedAt: at(0) })
  return { template: list.at(-1) }
}
