import apiClient from '@/api/index'

export const createCheckoutSession = (payload = {}) => {
    return apiClient.post('/v2/subscriptions/create-checkout-session', payload)
}
