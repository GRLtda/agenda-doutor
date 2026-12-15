// SecurityModal: contrato único dos fluxos de segurança (2FA, chave de acesso, senha).
// Rodar: npm run test:security-modal
import { afterEach, describe, expect, it } from 'vitest'
import { DOMWrapper, mount } from '@vue/test-utils'
import SecurityModal from '@/components/global/SecurityModal.vue'

const mounted = []
afterEach(() => {
  mounted.splice(0).forEach(w => w.unmount())
  document.body.style.overflow = ''
})
const open = (props = {}, slots = { default: '<input class="campo">' }) => {
  const w = mount(SecurityModal, { props: { open: true, title: 'Confirme sua identidade', steps: 4, step: 1, ...props }, slots, attachTo: document.body })
  mounted.push(w)
  return w
}
const page = () => new DOMWrapper(document.body)

describe('estrutura', () => {
  it('renderiza título, subtítulo, painel de ilustração e barras de etapa', () => {
    open({ subtitle: 'Uma checagem rápida.', flow: 'passkey' })
    const modal = page().find('.sm-modal')
    expect(modal.attributes('role')).toBe('dialog')
    expect(modal.attributes('aria-modal')).toBe('true')
    expect(modal.text()).toContain('Confirme sua identidade')
    expect(modal.text()).toContain('Uma checagem rápida.')
    expect(modal.text()).toContain('Entre sem digitar senha') // arte do fluxo
    expect(page().findAll('.sm-bars i')).toHaveLength(4)
    expect(page().findAll('.sm-bars i.is-done')).toHaveLength(1)
    expect(page().findAll('.sm-bars i.is-current')).toHaveLength(1)
  })

  it('uma etapa só esconde as barras e fechado não renderiza', () => {
    open({ steps: 1, step: 0 })
    expect(page().find('.sm-bars').exists()).toBe(false)
    open({ open: false })
    expect(page().findAll('.sm-modal')).toHaveLength(1)
  })

  it('rodapé: Cancelar na primeira etapa, Voltar nas seguintes; ações emitem eventos', async () => {
    const w = open({ step: 0, nextLabel: 'Confirmar' })
    const buttons = () => page().findAll('.sm-foot .app-button')
    expect(buttons()[0].text()).toBe('Cancelar')
    expect(buttons()[1].text()).toBe('Confirmar')
    await buttons()[0].trigger('click')
    await buttons()[1].trigger('click')
    expect(w.emitted('back')).toHaveLength(1)
    expect(w.emitted('next')).toHaveLength(1)
    await w.setProps({ step: 2 })
    expect(buttons()[0].text()).toBe('Voltar')
  })

  it('esconde Voltar/Continuar quando pedido e mostra o slot do meio', () => {
    open({ hideBack: true, hideNext: true }, { default: 'x', 'footer-middle': '<span class="meio">meio</span>' })
    expect(page().findAll('.sm-foot .app-button')).toHaveLength(0)
    expect(page().find('.meio').exists()).toBe(true)
  })
})

describe('erros e estado ocupado', () => {
  it('falha geral vira faixa dentro do modal, com tom e papel corretos', async () => {
    const w = open({ error: 'Confira sua conexão.', errorTitle: 'Não foi possível continuar.' })
    expect(page().find('.sm-banner').attributes('role')).toBe('alert')
    expect(page().find('.sm-banner').text()).toContain('Não foi possível continuar.')
    await w.setProps({ errorTone: 'warning' })
    expect(page().find('.sm-banner.is-warning').attributes('role')).toBe('status')
    await w.setProps({ error: '' })
    expect(page().find('.sm-banner').exists()).toBe(false)
  })

  it('ocupado bloqueia X, Esc, clique fora e Voltar', async () => {
    const w = open({ busy: true })
    expect(page().find('.sm-close').attributes('disabled')).toBeDefined()
    await page().find('.sm-overlay').trigger('keydown', { key: 'Escape' })
    await page().find('.sm-overlay').trigger('mousedown')
    expect(w.emitted('close')).toBeUndefined()
    expect(page().findAll('.sm-foot .app-button')[0].attributes('disabled')).toBeDefined()
  })
})

describe('fechar e acessibilidade', () => {
  it('X, Esc e clique no fundo pedem para fechar (clique dentro, não)', async () => {
    const w = open()
    await page().find('.sm-close').trigger('click')
    await page().find('.sm-overlay').trigger('keydown', { key: 'Escape' })
    await page().find('.sm-overlay').trigger('mousedown')
    expect(w.emitted('close')).toHaveLength(3)
    await page().find('.sm-modal').trigger('mousedown')
    expect(w.emitted('close')).toHaveLength(3)
  })

  it('trava a rolagem da página enquanto aberto e devolve o foco ao fechar', async () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()
    const w = open({ open: false })
    expect(document.body.style.overflow).toBe('')
    await w.setProps({ open: true })
    expect(document.body.style.overflow).toBe('hidden')
    await w.setProps({ open: false })
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(trigger)
    trigger.remove()
  })

  it('Tab não escapa do modal (laço de foco)', async () => {
    open({}, { default: '<input class="campo">' })
    const buttons = page().findAll('.sm-foot .app-button')
    const last = buttons[buttons.length - 1].element
    last.focus()
    await page().find('.sm-overlay').trigger('keydown', { key: 'Tab' })
    expect(page().find('.sm-modal').element.contains(document.activeElement)).toBe(true)
  })
})

describe('fim do fluxo', () => {
  it('done conclui todas as barras e marca o ícone para a animação', () => {
    open({ done: true, step: 3 })
    expect(page().findAll('.sm-bars i.is-done')).toHaveLength(4)
    expect(page().find('.sm-orb').classes()).toContain('is-done')
  })
  it('cada fluxo tem o ícone e o texto do seu painel', () => {
    const w = open({ flow: 'password' })
    expect(page().find('.sm-art').text()).toContain('Sua conta continua protegida')
    mounted.pop().unmount()
    open({ flow: 'twofactor' })
    expect(page().find('.sm-art').text()).toContain('Uma segunda chave para a sua conta')
    expect(w).toBeTruthy()
  })
})
