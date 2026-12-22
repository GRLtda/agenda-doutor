import apiClient from './index'

export const registerFcmToken = (token) => {
    return apiClient.post('/v2/notifications/token', { token })
}

export const unregisterFcmToken = (token) => {
    return apiClient.post('/v2/notifications/token/remove', { token })
}

// Sem ids: marca todas como lidas (contrato original). Com ids: só os
// avisos listados — um item agrupado na interface reúne vários registros.
export const markNotificationsAsRead = (ids) => {
    return ids?.length
        ? apiClient.post('/v2/notifications/read', { ids })
        : apiClient.post('/v2/notifications/read')
}
