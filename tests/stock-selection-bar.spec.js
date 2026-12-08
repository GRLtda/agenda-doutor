import { describe, it, expect, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import AppTableList from '@/components/global/AppTableList.vue'
import AppTableSelectionBar from '@/components/global/AppTableSelectionBar.vue'

const items = [{ _id: 'a', nome: 'Um' }, { _id: 'b', nome: 'Dois' }]
let wrapper

function render(props = {}) {
  wrapper = mount(AppTableList, {
    attachTo: document.body,
    props: { items, selectable: true, selectedKeys: ['a', 'b'], selectionItemSingular: 'kit', selectionItemPlural: 'kits', ...props },
    slots: {
      default: '<table><tbody><tr><td>Linha</td></tr></tbody></table>',
      'selection-actions': '<button class="dropdown-item">Excluir</button>',
    },
  })
  return wrapper
}

afterEach(() => { wrapper?.unmount(); wrapper = null })

describe('Barra de seleção das tabelas', () => {
  it('flutua por padrão fora da tabela, direto no body, e conta os selecionados', () => {
    render()
    const bar = document.body.querySelector('.selection-bar.is-floating')
    expect(bar).not.toBeNull()
    expect(bar.parentElement).toBe(document.body)
    expect(wrapper.element.contains(bar)).toBe(false)
    expect(bar.textContent).toContain('2')
    expect(bar.textContent).toContain('kits selecionados')
  })

  it('só aparece quando há linhas marcadas e some ao limpar', async () => {
    render({ selectedKeys: [] })
    expect(document.body.querySelector('.selection-bar')).toBeNull()
    await wrapper.setProps({ selectedKeys: ['a'] })
    expect(document.body.querySelector('.selection-bar')).not.toBeNull()
    document.body.querySelector('.selection-clear').click()
    expect(wrapper.emitted('update:selectedKeys').at(-1)).toEqual([[]])
  })

  it('mantém as posições antigas dentro da tabela quando pedidas', () => {
    render({ selectionPosition: 'top' })
    expect(wrapper.element.querySelector('.selection-bar.is-top')).not.toBeNull()
    expect(document.body.querySelector(':scope > .selection-bar')).toBeNull()
  })

  it('usa a posição flutuante também quando usada sozinha', () => {
    const solo = mount(AppTableSelectionBar, { attachTo: document.body, props: { count: 1 } })
    expect(document.body.querySelector(':scope > .selection-bar.is-floating')).not.toBeNull()
    solo.unmount()
  })
})
