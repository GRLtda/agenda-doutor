import apiClient from './index'
import type { BoardData, ContactCard, FunnelCard, FunnelCardDetail, FunnelStage, LostReason } from '@/features/funnel/funnel'

// Funil de atendimento. Contrato: api-clinic/docs/FUNIL.md · front: docs/funil.md
const base = '/v2/funil'
type Reply<T> = { data: { data: T } }
const data = async <T>(request: Promise<Reply<T>>): Promise<T> => (await request).data.data
export interface CardInput { interest?: string | null; note?: string | null; valueCents?: number | null; name?: string }

export const getBoard = () => data<BoardData>(apiClient.get(base))
export const setFunnelEnabled = (enabled: boolean) => data<{ settings: BoardData['settings'] }>(apiClient.put(`${base}/settings`, { enabled }))
export const getLostCards = (page = 1) => data<{ items: FunnelCard[]; pagination: { page: number; pages: number; total: number } }>(apiClient.get(`${base}/lost`, { params: { page, limit: 20 } }))
export const getContactCard = (contactId: string) => data<ContactCard>(apiClient.get(`${base}/contacts/${contactId}`))
export const getCard = async (id: string) => (await data<{ card: FunnelCardDetail }>(apiClient.get(`${base}/cards/${id}`))).card
export const createCard = async (input: CardInput & { contactId?: string; patientId?: string; phone?: string }) => (await data<{ card: FunnelCard }>(apiClient.post(`${base}/cards`, input))).card
export const updateCard = async (id: string, input: CardInput) => (await data<{ card: FunnelCard }>(apiClient.patch(`${base}/cards/${id}`, input))).card
export const moveCard = async (id: string, stage: FunnelStage) => (await data<{ card: FunnelCard }>(apiClient.post(`${base}/cards/${id}/move`, { stage }))).card
export const loseCard = async (id: string, reason: LostReason, note: string) => (await data<{ card: FunnelCard }>(apiClient.post(`${base}/cards/${id}/lose`, { reason, note: note || null }))).card
export const dismissCard = async (id: string) => (await data<{ card: FunnelCard }>(apiClient.post(`${base}/cards/${id}/dismiss`))).card
