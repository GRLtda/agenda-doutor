import { reactive } from 'vue'
const user = reactive({ paymentIssue: null, name: 'Marina Alves', email: 'marina@sorrisovivo.com.br', clinic: { name: 'Clínica Sorriso Vivo', cnpj: '12345678000190', responsibleName: 'Marina Alves', address: { street: 'Av. Brasil', number: '123', district: 'Centro', city: 'São Paulo', state: 'SP' }, workingHours: [{day:'Segunda'},{day:'Terça'}], logoUrl: '' } })
export const useAuthStore = () => ({ user, isAuthenticated: new URLSearchParams(location.search).get('login') !== '0', fetchUser: async () => {}, logout: async () => {} })
