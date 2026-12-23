// api/clinics.js — clínica na v2 (API: docs/CLINICA_V2.md)
// Cada função devolve { data } já sem o envelope. Erros seguem em response.data.error.

import apiClient from './index'

const BASE = '/v2/clinics'

export const createClinic = async (clinicData) => ({ data: (await apiClient.post(BASE, clinicData)).data.data.clinic })

export const updateClinic = async (clinicData) => ({ data: (await apiClient.patch(BASE, clinicData)).data.data.clinic })

export const uploadClinicLogo = async (formData) => {
  const response = await apiClient.post(`${BASE}/logo`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
  return { data: response.data.data }
}
