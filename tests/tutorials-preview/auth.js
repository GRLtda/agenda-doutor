import { reactive } from 'vue'
const auth = reactive({
  user: {
    _id: 'tutorial-preview-user',
    name: 'Dra. Ana',
    email: 'ana@example.com',
    role: 'owner',
    clinic: {
      _id: 'tutorial-preview-clinic',
      name: 'Clínica de demonstração',
      plan: 'premium',
      subscriptionStatus: 'active',
    },
  },
  securityAlerts: [],
  hasPassword: true,
})
export const useAuthStore = () => auth
