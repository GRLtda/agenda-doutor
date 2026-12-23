// API simulada em memória para a prévia da equipe. ?erro=1 faz as ações falharem com o motivo da API.
const params = new URLSearchParams(window.location.search)
const failing = params.get('erro') === '1'
const day = 24 * 60 * 60 * 1000
const photo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#f59e0b"/><circle cx="20" cy="16" r="7" fill="#fff"/><path d="M6 40c2-10 10-12 14-12s12 2 14 12z" fill="#fff"/></svg>')}`

const state = {
  activeEmployees: [
    { _id: 'u1', name: 'Dra. Ana Lima', email: 'ana.lima@clinica.test', phone: '(11) 99999-0000', role: 'owner', profilePhotoUrl: photo },
    { _id: 'u2', name: 'Bruno Costa', email: 'bruno.costa@clinica.test', phone: '', role: 'recepcionista', profilePhotoUrl: null },
    { _id: 'u3', name: 'Dr. Carlos Mendes', email: 'carlos.mendes@clinica.test', phone: '11988881111', role: 'medico', profilePhotoUrl: photo },
    { _id: 'u4', name: 'Fernanda Rocha', email: 'fernanda.rocha.com.um.email.bem.comprido@clinica.test', phone: '(21) 97777-2222', role: 'gerente', profilePhotoUrl: 'https://invalid.invalid/foto.jpg' },
  ],
  pendingInvitations: [
    { _id: 'i1', email: 'novo.membro@clinica.test', role: 'medico', createdAt: new Date(Date.now() - 2 * day).toISOString(), tokenExpires: new Date(Date.now() + 5 * day).toISOString(), token: 'tok-1' },
    { _id: 'i2', email: 'convite.antigo@clinica.test', role: 'gerente', createdAt: new Date(Date.now() - 10 * day).toISOString(), tokenExpires: new Date(Date.now() - 3 * day).toISOString(), token: 'tok-2' },
    { _id: 'i3', email: 'recepcao.nova@clinica.test', role: 'recepcionista', createdAt: new Date(Date.now() - 1 * day).toISOString(), tokenExpires: new Date(Date.now() + 6 * day).toISOString(), token: 'tok-3' },
  ],
}
const wait = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 350))
const reject = (message) => new Promise((_, rej) => setTimeout(() => rej({ response: { data: { message } } }), 350))

export const getEmployeesAndInvites = () => wait({ data: JSON.parse(JSON.stringify(state)) })
// ?convite=ok faz o convite dar certo (mostra a tela "Convite criado"); sem ele, falha com o motivo da API.
const inviteSucceeds = new URLSearchParams(window.location.search).get('convite') === 'ok'
export const inviteEmployee = ({ email, role } = {}) => {
  if (!inviteSucceeds) return reject('Já existe um convite pendente para este e-mail.')
  const invitation = {
    _id: `i${Date.now()}`,
    email,
    role,
    createdAt: new Date().toISOString(),
    tokenExpires: new Date(Date.now() + 7 * day).toISOString(),
    token: 'tok-novo-convite-4f9a2c',
  }
  state.pendingInvitations.unshift(invitation)
  return wait({ data: { invitation } })
}
export const deactivateEmployee = (id) => {
  if (failing) return reject('Funcionário não encontrado na equipe desta clínica.')
  state.activeEmployees = state.activeEmployees.filter((e) => e._id !== id)
  return wait({})
}
export const updateEmployeeRole = (id, role) => {
  if (failing) return reject('Limite de médicos atingido para o plano Premium. Máximo permitido: 2 médico(s).')
  const employee = state.activeEmployees.find((e) => e._id === id)
  if (employee) employee.role = role
  return wait({})
}
const limits = params.get('plano') === 'basic'
  ? { includedDoctors: 1, currentDoctors: 0, pendingInvites: 0, availableSlots: 0 }
  : params.get('vagas') === '0'
    ? { includedDoctors: 3, currentDoctors: 1, pendingInvites: 1, availableSlots: 0 }
    : { includedDoctors: 3, currentDoctors: 1, pendingInvites: 0, availableSlots: 1 }
export const getPlanLimits = () => wait(limits)
export const getInvitationDetails = () => wait({ data: {} })
export const cancelInvitation = (id) => {
  if (failing) return reject('Convite pendente não encontrado.')
  state.pendingInvitations = state.pendingInvitations.filter((i) => i._id !== id)
  return wait({})
}
