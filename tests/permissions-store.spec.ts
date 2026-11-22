/**
 * Store de permissões, composable e diretiva v-can (elemento AUSENTE do DOM,
 * reagindo em tempo real), incluindo a troca de versão vinda da API.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick, withDirectives } from 'vue'
import { mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({ fetchMyPermissions: vi.fn() }))
vi.mock('@/api/permissions', () => api)

import { usePermissionsStore } from '@/stores/permissions'
import { vCan } from '@/directives/can'

const payload = (permissions: string[], extra: Record<string, unknown> = {}) => ({
  permissionsVersion: `v-${permissions.join('|')}`, permissions, permissionScopes: Object.fromEntries(permissions.map((p) => [p, 'all'])), isOwner: false,
  role: { id: 'r', key: 'x', name: 'Cargo', isSystem: false }, unitIds: [], catalogVersion: 1, ...extra,
})

beforeEach(() => {
  setActivePinia(createPinia())
  api.fetchMyPermissions.mockReset()
})

describe('can / canAny / canAll', () => {
  it('sem carregar do servidor, nada é liberado (nem do cache do navegador)', () => {
    const store = usePermissionsStore()
    expect(store.can('pacientes.view')).toBe(false)
    expect(store.canAny(['pacientes.view'])).toBe(false)
    expect(store.canAll(['pacientes.view'])).toBe(false)
  })
  it('aplica o que veio do servidor e ignora chaves fora do catálogo', () => {
    const store = usePermissionsStore()
    store.applyFromServer(payload(['pacientes.view', 'agenda.view', 'financeiro.apagar_tudo']))
    expect(store.can('pacientes.view')).toBe(true)
    expect(store.can('financeiro.view')).toBe(false)
    expect(store.canAny(['financeiro.view', 'agenda.view'])).toBe(true)
    expect(store.canAll(['financeiro.view', 'agenda.view'])).toBe(false)
    expect(store.canAll([])).toBe(false)
    expect(store.granted.has('financeiro.apagar_tudo' as never)).toBe(false)
    expect(store.scopeOf('agenda.view')).toBe('all')
  })
  it('falha ao carregar deixa o status em erro (tela de recuperação) e não libera nada', async () => {
    api.fetchMyPermissions.mockRejectedValue(new Error('offline'))
    const store = usePermissionsStore()
    expect(await store.ensureLoaded()).toBe(false)
    expect(store.status).toBe('error')
    expect(store.can('pacientes.view')).toBe(false)
    expect(store.lastError).toMatch(/Verifique sua conexão/)
  })
  it('versão nova no cabeçalho da API recarrega as permissões', async () => {
    const store = usePermissionsStore()
    store.applyFromServer(payload(['financeiro.view']))
    api.fetchMyPermissions.mockResolvedValue(payload(['agenda.view']))
    expect(await store.syncVersion(store.version)).toBe(false)
    expect(await store.syncVersion('outra-versao')).toBe(true)
    expect(store.can('financeiro.view')).toBe(false)
    expect(store.can('agenda.view')).toBe(true)
  })
  it('reset na saída da sessão apaga tudo', () => {
    const store = usePermissionsStore()
    store.applyFromServer(payload(['pacientes.view']))
    store.reset()
    expect(store.can('pacientes.view')).toBe(false)
    expect(store.status).toBe('idle')
  })
})

describe('diretiva v-can', () => {
  const Host = defineComponent({
    props: { value: { type: [String, Array], required: true }, all: { type: Boolean, default: false } },
    setup(props) {
      return () => h('div', { class: 'host' }, [
        withDirectives(h('button', { class: 'protegido' }, 'Iniciar atendimento'), [[vCan, props.value, '', props.all ? { all: true } : {}]]),
        h('span', { class: 'livre' }, 'sempre'),
      ])
    },
  })

  it('sem permissão o elemento NÃO existe no DOM (não é só display:none)', async () => {
    const wrapper = mount(Host, { props: { value: 'atendimentos.iniciar' }, attachTo: document.body })
    await nextTick()
    expect(wrapper.find('.protegido').exists()).toBe(false)
    expect(wrapper.html()).not.toContain('Iniciar atendimento')
    expect(wrapper.find('.livre').exists()).toBe(true)
    wrapper.unmount()
  })
  it('aparece e some em tempo real quando a permissão muda', async () => {
    const store = usePermissionsStore()
    const wrapper = mount(Host, { props: { value: ['atendimentos.iniciar', 'atendimentos.finalizar'] }, attachTo: document.body })
    store.applyFromServer(payload(['atendimentos.finalizar']))
    await nextTick()
    expect(wrapper.find('.protegido').exists()).toBe(true)
    store.applyFromServer(payload([]))
    await nextTick()
    expect(wrapper.find('.protegido').exists()).toBe(false)
    wrapper.unmount()
  })
  it('modificador .all exige todas as permissões', async () => {
    const store = usePermissionsStore()
    store.applyFromServer(payload(['financeiro.view']))
    const wrapper = mount(Host, { props: { value: ['financeiro.view', 'financeiro.valores'], all: true }, attachTo: document.body })
    await nextTick()
    expect(wrapper.find('.protegido').exists()).toBe(false)
    store.applyFromServer(payload(['financeiro.view', 'financeiro.valores']))
    await nextTick()
    expect(wrapper.find('.protegido').exists()).toBe(true)
    wrapper.unmount()
  })
})
