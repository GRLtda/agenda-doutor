// A Lia só aparece como botão, para conferir que não cobre o chat.
import { defineStore } from 'pinia'
export const useLiaStore = defineStore('lia', () => ({ isAvailable: true, isOpen: false }))
