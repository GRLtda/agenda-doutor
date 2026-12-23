// Editar anotação: usa o mesmo editor e devolve o rascunho. docs/detalhes-paciente.md
import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ store: null, content: '', toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/patientNotes', () => ({ usePatientNotesStore: () => mocks.store }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { name: 'Ana' } }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('vue-toastification', () => ({ useToast: () => mocks.toast }))
vi.mock('@tiptap/vue-3', async () => {
  const { shallowRef } = await import('vue')
  return {
    EditorContent: { template: '<div />' },
    useEditor: () => shallowRef({ isEmpty: false, storage: { markdown: { getMarkdown: () => mocks.content } }, commands: { setContent: (value) => { mocks.content = value }, focus: vi.fn() } }),
  }
})
vi.mock('@/components/shared/EditorToolbar.vue', () => ({ default: { template: '<div />' } }))
import PatientNotesTab from '@/components/pages/pacientes/PatientNotesTab.vue'

vi.stubGlobal('IntersectionObserver', class { observe() {} })

it('edita a anotação, mantém o texto se falhar e devolve o rascunho ao salvar', async () => {
  const note = { _id: 'n1', content: 'Alergia a látex', createdAt: '2026-12-01T12:00:00Z' }
  mocks.store = reactive({ notes: [note], pagination: { totalCount: 1 }, fetchNotes: vi.fn(), createNote: vi.fn(), updateNoteContent: vi.fn().mockResolvedValueOnce({ success: false, error: 'Sem conexão.' }).mockResolvedValue({ success: true }) })
  const wrapper = mount(PatientNotesTab, { props: { patientId: 'p1' } })
  await flushPromises()
  mocks.content = 'rascunho'
  await wrapper.find('[aria-label="Editar nota"]').trigger('click')
  expect(mocks.content).toBe('Alergia a látex')
  expect(wrapper.text()).toContain('Editar Anotação')
  mocks.content = 'Alergia a látex e iodo'
  await wrapper.find('.header-save-btn').trigger('click')
  await flushPromises()
  expect(mocks.toast.error).toHaveBeenCalledWith('Sem conexão.')
  expect(mocks.content).toBe('Alergia a látex e iodo')
  await wrapper.find('.header-save-btn').trigger('click')
  await flushPromises()
  expect(mocks.store.updateNoteContent).toHaveBeenLastCalledWith('n1', 'Alergia a látex e iodo')
  expect(mocks.store.createNote).not.toHaveBeenCalled()
  expect(mocks.content).toBe('rascunho')
  expect(wrapper.text()).toContain('Nova Anotação')
})
