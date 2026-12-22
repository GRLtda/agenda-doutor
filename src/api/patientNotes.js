// Anotações do paciente na v2. As funções devolvem `{ data }` já sem o envelope.
import api from './index'

const BASE = '/v2/patients'
const payload = async (request) => (await request).data.data
const one = async (request) => ({ data: (await payload(request)).note })

export const getNotesByPatient = async (patientId, params = {}) => {
    const { notes, pagination } = await payload(api.get(`${BASE}/${patientId}/notes`, { params }))
    const { page, limit, total, pages } = pagination
    return { data: { notes, pagination: { page, limit, totalCount: total, totalPages: pages, hasMore: page < pages } } }
}

export const createNote = (patientId, noteData) => one(api.post(`${BASE}/${patientId}/notes`, noteData))

export const updateNote = (noteId, noteData) => one(api.patch(`${BASE}/notes/${noteId}`, noteData))

export const deleteNote = (noteId) => api.delete(`${BASE}/notes/${noteId}`)
