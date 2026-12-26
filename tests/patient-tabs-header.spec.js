// PatientTabHeader (só resta nas anotações do atendimento) e regras das abas da ficha.
// Documentação: docs/detalhes-paciente.md#estrutura
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { Folder } from 'lucide-vue-next'
import PatientTabHeader from '@/components/pages/pacientes/PatientTabHeader.vue'

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

describe('PatientTabHeader', () => {
  it('mostra o ícone ao lado do título e o subtítulo embaixo', () => {
    const wrapper = mount(PatientTabHeader, {
      props: { icon: Folder, title: 'Galeria', subtitle: 'Fotos e documentos.' },
    })
    expect(wrapper.get('h3.tab-header-title').text()).toBe('Galeria')
    expect(wrapper.get('.tab-header-subtitle').text()).toBe('Fotos e documentos.')
    expect(wrapper.find('svg.tab-header-icon').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('.tab-header-actions').exists()).toBe(false)
  })

  it('não desenha o subtítulo quando ele não é informado', () => {
    const wrapper = mount(PatientTabHeader, { props: { icon: Folder, title: 'Galeria' } })
    expect(wrapper.find('.tab-header-subtitle').exists()).toBe(false)
  })

  it('coloca as ações da aba à direita pelo slot actions', () => {
    const wrapper = mount(PatientTabHeader, {
      props: { icon: Folder, title: 'Termos' },
      slots: { actions: '<button class="acao">Enviar</button>' },
    })
    expect(wrapper.get('.tab-header-actions .acao').text()).toBe('Enviar')
  })
})

describe('Abas dos detalhes do paciente', () => {
  it('na ficha nenhuma aba usa mais o cabeçalho antigo: o título vem do PatientPanel', () => {
    expect(read('src/views/pages/pacientes/PatientDetailView.vue')).not.toContain('PatientTabHeader')
    expect(read('src/components/pages/pacientes/PatientNotesTab.vue')).toContain('title="Anotações"') // atendimento
  })

  it('o cabeçalho de aba só aparece fora do modo compacto das anotações (atendimento)', () => {
    expect(read('src/components/pages/pacientes/PatientNotesTab.vue')).toMatch(/<PatientTabHeader\s+v-if="!compactMode"/)
  })
})

describe('Galeria dos pacientes', () => {
  const gallery = read('src/views/pages/pacientes/components/PatientGalleryWorkspace.vue')

  it('não usa botão de texto feito à mão: todos são AppButton', () => {
    expect(gallery).not.toMatch(/class="btn[ "]/)
    expect(gallery).not.toMatch(/\.btn[ ,.{:]/)
  })
})
