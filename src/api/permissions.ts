/**
 * Cliente da API de permissões (`/v2/permissions`). Ver docs/permissoes.md.
 */
import apiClient from './index'
import type { GrantedScope, PermissionKey, PermissionScope } from '@/permissions/catalog'

export type BaseRole = 'gerente' | 'medico' | 'recepcionista' | 'owner'

export interface RolePermission { key: PermissionKey; scope: GrantedScope }

export interface MyPermissions {
  permissionsVersion: string
  permissions: PermissionKey[]
  permissionScopes: Partial<Record<PermissionKey, GrantedScope>>
  isOwner: boolean
  role: { id: string | null; key: string; name: string; isSystem: boolean }
  unitIds: string[]
  catalogVersion: number
}

export interface ClinicRole {
  _id: string
  key: string
  name: string
  description: string
  baseRole: BaseRole
  permissions: RolePermission[]
  isSystem: boolean
  systemKey: string | null
  isProtected: boolean
  revision: number
  memberCount: number
  updatedAt: string | null
}

export interface MemberAccess {
  _id: string
  name: string
  email: string
  isActive: boolean
  isSelf: boolean
  baseRole: BaseRole
  role: { id: string | null; key: string; name: string; isSystem: boolean }
  overrides: { grant: Array<{ key: PermissionKey; scope: GrantedScope }>; deny: PermissionKey[] }
  unitIds: string[]
  effective: Omit<MyPermissions, 'unitIds' | 'catalogVersion'>
  canManage: boolean
}

export interface RoleInput {
  name: string
  description?: string
  baseRole?: Exclude<BaseRole, 'owner'>
  permissions: RolePermission[]
}

interface Envelope<T> { success: boolean; data: T }

export const fetchMyPermissions = async (): Promise<MyPermissions> =>
  (await apiClient.get<Envelope<MyPermissions>>('/v2/permissions/me')).data.data

export const fetchRoles = async (): Promise<ClinicRole[]> =>
  (await apiClient.get<Envelope<ClinicRole[]>>('/v2/permissions/roles')).data.data

export const fetchRole = async (id: string): Promise<ClinicRole> =>
  (await apiClient.get<Envelope<ClinicRole>>(`/v2/permissions/roles/${id}`)).data.data

export const createRole = async (input: RoleInput & { copyFromRoleId?: string }): Promise<ClinicRole> =>
  (await apiClient.post<Envelope<ClinicRole>>('/v2/permissions/roles', input)).data.data

export const updateRole = async (id: string, input: Partial<RoleInput> & { revision: number }): Promise<ClinicRole> =>
  (await apiClient.put<Envelope<ClinicRole>>(`/v2/permissions/roles/${id}`, input)).data.data

export const duplicateRole = async (id: string, name: string): Promise<ClinicRole> =>
  (await apiClient.post<Envelope<ClinicRole>>(`/v2/permissions/roles/${id}/duplicate`, { name })).data.data

export const deleteRole = async (id: string, reassignToRoleId?: string): Promise<{ reassigned: number }> =>
  (await apiClient.delete<Envelope<{ reassigned: number }>>(`/v2/permissions/roles/${id}`, { data: reassignToRoleId ? { reassignToRoleId } : {} })).data.data

export const fetchMembers = async (): Promise<MemberAccess[]> =>
  (await apiClient.get<Envelope<MemberAccess[]>>('/v2/permissions/members')).data.data

export const updateMemberAccess = async (id: string, input: { roleId?: string; grant?: RolePermission[]; deny?: PermissionKey[]; unitIds?: string[] }): Promise<MemberAccess> =>
  (await apiClient.put<Envelope<MemberAccess>>(`/v2/permissions/members/${id}`, input)).data.data

export type { PermissionScope }

/** Troca só o cargo (exige `equipe.change_role` ou `equipe.manage_permissions`). */
export const changeMemberRole = async (id: string, roleId: string): Promise<MemberAccess> =>
  (await apiClient.put<Envelope<MemberAccess>>(`/v2/permissions/members/${id}/role`, { roleId })).data.data
