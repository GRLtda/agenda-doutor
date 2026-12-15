// Peças da aba Segurança do perfil: StatusPill, SecurityCard, SecurityRow, SecurityOverview e FormAlert.
// Rodar: npm run test:security-modal
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { Fingerprint } from 'lucide-vue-next'
import StatusPill from '@/components/global/StatusPill.vue'
import FormAlert from '@/components/global/FormAlert.vue'
import SecurityCard from '@/components/profile/SecurityCard.vue'
import SecurityRow from '@/components/profile/SecurityRow.vue'
import SecurityOverview from '@/components/profile/SecurityOverview.vue'
import SecurityActionBlock from '@/components/profile/SecurityActionBlock.vue'

describe('StatusPill', () => {
  it('mostra o texto com a cor do tom e ponto quando não há ícone', () => {
    const w = mount(StatusPill, { props: { tone: 'success' }, slots: { default: 'Ativa' } })
    expect(w.text()).toBe('Ativa')
    expect(w.classes()).toContain('is-success')
    expect(w.find('.sp-dot').exists()).toBe(true)
  })
  it('com ícone, troca o ponto pelo ícone; tom padrão é neutro', () => {
    const w = mount(StatusPill, { props: { icon: Fingerprint }, slots: { default: 'Chave' } })
    expect(w.find('.sp-dot').exists()).toBe(false)
    expect(w.find('svg').exists()).toBe(true)
    expect(w.classes()).toContain('is-neutral')
  })
})

describe('FormAlert (variante nova)', () => {
  it('warning e borderless aplicam as classes e o papel de status', () => {
    const w = mount(FormAlert, { props: { variant: 'warning', borderless: true, title: 'Atenção' }, slots: { default: 'Texto' } })
    expect(w.classes()).toEqual(expect.arrayContaining(['is-warning', 'is-borderless']))
    expect(w.attributes('role')).toBe('status')
    expect(w.text()).toContain('Atenção')
  })
  it('erro continua com role alert e com contorno', () => {
    const w = mount(FormAlert, { props: { variant: 'error' } })
    expect(w.attributes('role')).toBe('alert')
    expect(w.classes()).not.toContain('is-borderless')
  })
})

describe('SecurityCard', () => {
  it('liga o título ao cartão e renderiza selo, ações e corpo nos slots', () => {
    const w = mount(SecurityCard, {
      props: { icon: Fingerprint, title: 'Chaves de acesso', titleId: 'sec-x', description: 'Descrição' },
      slots: { badge: '<i class="b">selo</i>', actions: '<button class="a">ação</button>', default: '<p class="corpo">corpo</p>' },
    })
    expect(w.attributes('aria-labelledby')).toBe('sec-x')
    expect(w.find('#sec-x').text()).toBe('Chaves de acesso')
    expect(w.find('.sc-title-row .b').exists()).toBe(true)
    expect(w.find('.sc-actions .a').exists()).toBe(true)
    expect(w.find('.sc-body .corpo').exists()).toBe(true)
    expect(w.find('.sc-desc').text()).toBe('Descrição')
  })
  it('sem ações nem corpo, não cria os blocos vazios; ícone neutro quando inativo', () => {
    const w = mount(SecurityCard, { props: { icon: Fingerprint, title: 'T', active: false } })
    expect(w.find('.sc-actions').exists()).toBe(false)
    expect(w.find('.sc-body').exists()).toBe(false)
    expect(w.find('.sc-tile').classes()).not.toContain('is-active')
  })
})

describe('SecurityRow', () => {
  it('mostra título e detalhe por props e aceita selo e ações', () => {
    const w = mount(SecurityRow, {
      props: { icon: Fingerprint, title: 'Mac da Ana', meta: 'Desde 01/12/2026' },
      slots: { badge: '<i class="b"></i>', actions: '<button class="a"></button>' },
    })
    expect(w.find('.sr-title').text()).toBe('Mac da Ana')
    expect(w.find('.sr-meta').text()).toBe('Desde 01/12/2026')
    expect(w.find('.b').exists() && w.find('.sr-actions .a').exists()).toBe(true)
  })
  it('o slot padrão substitui título e detalhe (renomeação em linha)', () => {
    const w = mount(SecurityRow, { props: { icon: Fingerprint, title: 'X' }, slots: { default: '<input class="campo">' } })
    expect(w.find('.campo').exists()).toBe(true)
    expect(w.find('.sr-title').exists()).toBe(false)
  })
})

describe('SecurityOverview', () => {
  it('incompleto: avisa, marca as barras e expõe o texto de acessibilidade', () => {
    const w = mount(SecurityOverview, { props: { active: 1, total: 3 }, slots: { action: '<button class="cta">Ativar</button>' } })
    expect(w.find('h1').text()).toContain('proteger sua conta ainda mais')
    expect(w.findAll('.so-meter i.is-on')).toHaveLength(1)
    expect(w.find('.so-meter').attributes('aria-label')).toBe('1 de 3 proteções ativas')
    expect(w.find('.cta').exists()).toBe(true)
    expect(w.classes()).not.toContain('is-complete')
  })
  it('completo: mensagem de conta protegida e todas as barras ligadas', () => {
    const w = mount(SecurityOverview, { props: { active: 3, total: 3 } })
    expect(w.find('h1').text()).toContain('bem protegida')
    expect(w.findAll('.so-meter i.is-on')).toHaveLength(3)
    expect(w.classes()).toContain('is-complete')
  })
  it('a quantidade segue o total (ex.: sem chaves de acesso no ambiente)', () => {
    const w = mount(SecurityOverview, { props: { active: 2, total: 2 } })
    expect(w.findAll('.so-meter i')).toHaveLength(2)
    expect(w.find('h1').text()).toContain('bem protegida')
  })
})

describe('SecurityActionBlock', () => {
  it('mostra título, riscos e o conteúdo extra (ex.: pedido de código inline)', () => {
    const w = mount(SecurityActionBlock, {
      props: { icon: Fingerprint, title: 'Desativar', danger: true, risks: ['Risco um.', 'Risco dois.'] },
      slots: { actions: '<button>Ir</button>', default: '<p class="extra">código</p>' },
    })
    expect(w.classes()).toContain('is-danger')
    expect(w.findAll('.sa-risks li')).toHaveLength(2)
    expect(w.find('.sa-risks-title').text()).toBe('Riscos de desativar')
    expect(w.find('.extra').exists()).toBe(true)
  })

  it('sem riscos não desenha a lista; título de risco padrão é "O que acontece"', () => {
    const w = mount(SecurityActionBlock, { props: { icon: Fingerprint, title: 'Gerar', risks: ['Um.'] } })
    expect(w.find('.sa-risks-title').text()).toBe('O que acontece')
    expect(mount(SecurityActionBlock, { props: { icon: Fingerprint, title: 'Só texto' } }).find('.sa-risks').exists()).toBe(false)
  })
})

describe('SecurityCard (slot top)', () => {
  it('renderiza o slot top antes do cabeçalho', () => {
    const w = mount(SecurityCard, { props: { icon: Fingerprint, title: 'Gerenciar' }, slots: { top: '<button class="back">Voltar</button>' } })
    expect(w.find('.sc-top .back').exists()).toBe(true)
    expect(w.element.firstElementChild.classList.contains('sc-top')).toBe(true)
  })
})
