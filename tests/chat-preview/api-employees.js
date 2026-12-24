// O resto da API vem do arquivo real só para as telas carregarem: sem servidor na prévia, essas chamadas falham sem sair do PC.
export * from '../../src/api/employees.js'
const wait = v => new Promise(r => setTimeout(() => r(v), 300))
export const getEmployeesAndInvites = () => wait({ data: { activeEmployees: [
  { _id: 'me', name: 'Ana Souza', role: 'gerente' },
  { _id: 'u2', name: 'Bia Lima', role: 'recepcionista' },
  { _id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' },
  { _id: 'u4', name: 'Dra. Paula Reis', role: 'owner' },
], pendingInvitations: [] } })
