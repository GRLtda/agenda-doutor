// Cargos simulados em memória. ?vagas=0 recusa cargo de médico com o motivo da API.
import { SYSTEM_ROLE_TEMPLATES, LEGACY_TEMPLATE_PERMISSIONS } from '../../../api-clinic/src/v2/acesso/permissions/permissions.catalog'

const full = new URLSearchParams(window.location.search).get('vagas') === '0'
const LIMIT = 'Não há mais vagas de médico para este cargo. Seu plano permite 3 médicos, contando o proprietário e os convites abertos. Fale com o suporte para aumentar.'
const reject = (message, field, code) => Promise.reject({ response: { status: 403, data: { code, message, field } } })
const roles = Object.values(SYSTEM_ROLE_TEMPLATES).map((t) => ({
  _id: t.key, key: t.key, name: t.name, description: t.description, baseRole: t.key, isSystem: true, systemKey: t.key,
  permissions: [...(t.key === 'recepcionista' ? LEGACY_TEMPLATE_PERMISSIONS.recepcionista : t.permissions)], isProtected: t.key === 'owner', revision: 1, memberCount: 1, updatedAt: null,
}))
const members = [['u1', 'Dra. Ana Lima', 'owner'], ['u2', 'Bruno Costa', 'recepcionista'], ['u3', 'Dr. Carlos Mendes', 'medico'], ['u4', 'Fernanda Rocha', 'gerente']].map(([_id, name, key]) => ({
  _id, name, email: '', isActive: true, isSelf: false, baseRole: key, role: { id: key, key, name: roles.find((r) => r.key === key).name, isSystem: true },
  overrides: { grant: [], deny: [] }, unitIds: [], effective: {}, canManage: key !== 'owner',
}))
const copy = (v) => JSON.parse(JSON.stringify(v))
export const fetchRoles = async () => copy(roles)
export const fetchMembers = async () => copy(members)
export const fetchMyPermissions = async () => ({})
export const createRole = async (input) => {
  if (full && input.baseRole === 'medico') return reject(LIMIT, 'baseRole', 'PLAN_DOCTOR_LIMIT')
  const role = { ...input, _id: `c${Date.now()}`, key: 'x', isSystem: false, systemKey: null, isProtected: false, revision: 1, memberCount: 0, updatedAt: null }
  roles.push(role)
  return copy(role)
}
export const updateRole = async (id, input) => {
  const role = roles.find((r) => r._id === id)
  if (full && input.baseRole === 'medico' && role.baseRole !== 'medico') return reject(LIMIT, 'baseRole', 'PLAN_DOCTOR_LIMIT')
  return copy(Object.assign(role, input, { revision: role.revision + 1 }))
}
export const duplicateRole = async (id, name) => createRole({ ...copy(roles.find((r) => r._id === id)), name })
export const deleteRole = async () => ({ reassigned: 0 })
export const updateMemberAccess = async (id, { roleId }) => {
  const role = roles.find((r) => r._id === roleId)
  if (full && role?.baseRole === 'medico') return reject(LIMIT, 'roleId', 'PLAN_DOCTOR_LIMIT')
  return copy(members.find((m) => m._id === id))
}
export const changeMemberRole = async (id, roleId) => updateMemberAccess(id, { roleId })
