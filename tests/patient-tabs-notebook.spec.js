// Anotações da ficha: escrever, não perder o rascunho e confirmar antes de descartar ou excluir. docs/detalhes-paciente.md
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ store: null, toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/stores/patientNotes', () => ({ usePatientNotesStore: () => mocks.store }))
vi.mock('@/lib/toast', () => ({ useToast: () => mocks.toast }))
vi.mock('@/components/pages/pacientes/PatientNoteEditor.vue', () => ({ __esModule: true, __isTeleport: false, default: { props: ['modelValue'], emits: ['update:modelValue'], template: '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' } }))
import PatientNotes from '@/components/pages/pacientes/PatientNotes.vue'
import { noteHtml, noteTitle } from '@/utils/noteText'

const ALERGIA = { _id: 'n1', content: '**Alergia** a látex', isPinned: true, createdAt: '2026-12-01T12:00:00Z', author: { name: 'Ana' } }
const HORARIO = { _id: 'n2', content: 'Prefere à noite', isPinned: false, createdAt: '2026-12-02T12:00:00Z', author: { name: 'Bia' } }
async function open({ notes = [ALERGIA, HORARIO], canEdit = true, drafts = reactive({}), fetched = { success: true } } = {}) {
  mocks.store = reactive({ notes, pagination: { hasMore: false }, isFetchingMore: false, fetchNotes: vi.fn().mockResolvedValue(fetched), createNote: vi.fn(), updateNoteContent: vi.fn(), togglePin: vi.fn(), deleteNote: vi.fn() })
  const wrapper = mount(PatientNotes, { props: { patientId: 'p1', canEdit, drafts } })
  await flushPromises()
  const button = label => wrapper.findAll('button').find(item => item.text().includes(label))
  return { wrapper, button, drafts }
}

const loaded = () => vi.dynamicImportSettled().then(flushPromises) // o editor vem sob demanda

describe('Anotações da ficha', () => {
  beforeEach(() => vi.clearAllMocks())

  it('não mostra as anotações do paciente anterior enquanto busca', async () => {
    mocks.store = reactive({ notes: [ALERGIA], pagination: {}, fetchNotes: vi.fn(() => new Promise(() => {})) })
    expect(mount(PatientNotes, { props: { patientId: 'p2' } }).text()).not.toContain('Alergia')
  })

  it('edita, mantém o texto se falhar e fecha ao salvar', async () => {
    const { wrapper, button } = await open()
    mocks.store.updateNoteContent.mockResolvedValueOnce({ success: false, error: 'Sem conexão.' }).mockResolvedValue({ success: true })
    await button('Editar').trigger('click'); await loaded()
    expect(button('Salvar').attributes('disabled')).toBeDefined()
    await wrapper.find('textarea').setValue('Alergia a látex e iodo')
    await button('Salvar').trigger('click')
    await flushPromises()
    expect(mocks.toast.error).toHaveBeenCalledWith('Sem conexão.')
    expect(wrapper.find('textarea').element.value).toBe('Alergia a látex e iodo')
    await button('Salvar').trigger('click')
    await flushPromises()
    expect(mocks.store.updateNoteContent).toHaveBeenLastCalledWith('n1', 'Alergia a látex e iodo')
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  it('guarda o rascunho ao olhar outra anotação e ao trocar de aba', async () => {
    const { wrapper, button, drafts } = await open()
    await button('Nova').trigger('click'); await loaded()
    await wrapper.find('textarea').setValue('Ligar amanhã')
    await button('Prefere à noite').trigger('click')
    expect(wrapper.find('textarea').exists()).toBe(false)
    wrapper.unmount()
    const again = await open({ drafts })
    await again.button('Ligar amanhã').trigger('click'); await loaded()
    expect(again.wrapper.find('textarea').element.value).toBe('Ligar amanhã')
  })

  it('pergunta antes de descartar só quando há texto', async () => {
    const { wrapper, button } = await open()
    await button('Nova').trigger('click'); await loaded()
    await button('Cancelar').trigger('click')
    expect(wrapper.emitted('ask')).toBeUndefined()
    await button('Nova').trigger('click'); await loaded()
    await wrapper.find('textarea').setValue('Algo')
    await button('Cancelar').trigger('click')
    expect(wrapper.find('textarea').exists()).toBe(true)
    wrapper.emitted('ask')[0][0].run()
    await flushPromises()
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  it('a primeira anotação do paciente abre depois de salva', async () => {
    const { wrapper, button } = await open({ notes: [] })
    await button('Escrever anotação').trigger('click'); await loaded()
    await wrapper.find('textarea').setValue('Prefere à noite')
    mocks.store.createNote.mockImplementation(async () => { mocks.store.notes.unshift(HORARIO); return { success: true, data: HORARIO } })
    await button('Salvar').trigger('click')
    await flushPromises()
    expect(mocks.store.createNote).toHaveBeenCalledWith('p1', 'Prefere à noite')
    expect(wrapper.find('.reader').text()).toBe('Prefere à noite')
  })

  it('sem permissão é só leitura e, se a busca falhar, deixa tentar de novo', async () => {
    const readonly = await open({ canEdit: false })
    for (const label of ['Nova', 'Editar']) expect(readonly.button(label)).toBeUndefined()
    const failed = await open({ fetched: { success: false } })
    await failed.button('Tentar de novo').trigger('click')
    expect(mocks.store.fetchNotes).toHaveBeenCalledTimes(2)
  })

  it('usa a primeira linha como título e limpa o HTML', () => {
    expect(noteTitle('### Próxima sessão\n\n- Olheiras')).toBe('Próxima sessão')
    expect(noteTitle('a'.repeat(80))).toHaveLength(65)
    expect(noteHtml('oi <img src=x onerror=alert(1)>')).not.toContain('<img')
  })
})
