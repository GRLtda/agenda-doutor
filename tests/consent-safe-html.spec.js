// Texto de termo e anotação nunca executa código na tela de outra pessoa.
import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ store: null }))
vi.mock('@/stores/consent-terms', () => ({ useConsentTermsStore: () => mocks.store }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { token: 't' } }) }))
vi.mock('canvas-confetti', () => ({ default: vi.fn() }))
import SignConsentTermView from '@/views/public/SignConsentTermView.vue'
import PatientNoteCard from '@/components/pages/pacientes/PatientNoteCard.vue'
import { sanitizeRecordHtml } from '@/utils/recordHtml'

const bad = '<img src=x onerror="alert(1)"><script>alert(1)</script> [link](javascript:alert(1)) <b onclick="x()">negrito</b>'
const isSafe = (element) => {
  expect(element.querySelector('img, script, a, iframe')).toBeNull()
  expect(element.innerHTML).not.toMatch(/onerror|onclick|javascript:/)
  expect(element.textContent).toContain('negrito')
}
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ scale: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn() })
})

it('página pública do termo limpa o texto e mantém o lugar da assinatura', async () => {
  mocks.store = reactive({ isLoading: false, publicTerm: { renderedContent: `${bad}\n\n{assinatura}`, template: { name: 'T' }, clinicInfo: {}, patientInfo: { name: 'Ana' } }, fetchPublicTerm: vi.fn().mockResolvedValue({ success: true }) })
  const wrapper = mount(SignConsentTermView)
  await flushPromises()
  isSafe(wrapper.find('.term-content').element)
  expect(wrapper.find('.signature-placeholder').exists()).toBe(true)
})

it('cartão de anotação limpa o texto e oferece editar só a quem pode', async () => {
  const note = { _id: 'n1', content: bad, createdAt: '2026-12-01T12:00:00Z' }
  const wrapper = mount(PatientNoteCard, { props: { note } })
  isSafe(wrapper.find('.note-content').element)
  await wrapper.find('[aria-label="Editar nota"]').trigger('click')
  expect(wrapper.emitted('edit')[0]).toEqual([note])
  expect(mount(PatientNoteCard, { props: { note, readonly: true } }).find('button').exists()).toBe(false)
})

it('a limpeza mantém tabela e títulos', () => {
  const html = '<h4>A</h4><table><tbody><tr><td>B</td></tr></tbody></table>'
  expect(sanitizeRecordHtml(html)).toBe(html)
})
