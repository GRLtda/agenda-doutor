/** Avisos de novidades já vistos pela pessoa logada. Ver docs/avisos-funcionalidades.md. */
import apiClient from './index'

export interface NoticeState { dismissedAt: string | null; openedAt: string | null }
export type NoticeStatus = 'dismissed' | 'opened'

export const fetchFeatureNotices = async (): Promise<Record<string, NoticeState>> =>
  (await apiClient.get<{ data: { notices: Record<string, NoticeState> } }>('/v2/feature-notices')).data.data.notices

export const saveFeatureNotice = async (key: string, status: NoticeStatus): Promise<void> => {
  await apiClient.put(`/v2/feature-notices/${encodeURIComponent(key)}`, { status })
}
