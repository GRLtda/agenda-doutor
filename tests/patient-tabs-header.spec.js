// Cabeçalho das abas dos detalhes do paciente (ícone, título e subtítulo curto).
// Documentação: docs/detalhes-paciente.md#cabeçalho-das-abas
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
  const view = read('src/views/pages/pacientes/PatientDetailView.vue')

  it('toda aba tem título com ícone e subtítulo pelo PatientTabHeader', () => {
    const titles = [
      'Detalhes do paciente', 'Anamneses', 'Histórico de Atendimentos', 'Procedimentos Realizados',
      'Planejamento Facial',
    ]
    titles.forEach((title) => expect(view).toContain(`title="${title}"`))
    expect((view.match(/<PatientTabHeader/g) || []).length).toBe(titles.length)
    // Anotações, Orçamentos, Termos e Galeria desenham o cabeçalho dentro do próprio componente.
    expect(read('src/components/pages/pacientes/PatientNotesTab.vue')).toContain('title="Anotações"')
    expect(read('src/components/pages/pacientes/PatientBudgetsTab.vue')).toContain('title="Orçamentos"')
    expect(read('src/components/pages/pacientes/PatientConsentTermsTab.vue')).toContain('title="Termos de Consentimento"')
    expect(read('src/views/pages/pacientes/components/PatientGalleryWorkspace.vue')).toContain('title="Galeria"')
  })

  it('subtítulos são curtos (até 70 caracteres) e terminam em ponto', () => {
    const files = [
      'src/views/pages/pacientes/PatientDetailView.vue',
      'src/components/pages/pacientes/PatientNotesTab.vue',
      'src/components/pages/pacientes/PatientBudgetsTab.vue',
      'src/components/pages/pacientes/PatientConsentTermsTab.vue',
      'src/views/pages/pacientes/components/PatientGalleryWorkspace.vue',
    ]
    const subtitles = files.flatMap((file) => [...read(file).matchAll(/(?<![:\w-])subtitle="([^"]+)"/g)].map((m) => m[1]))
    expect(subtitles).toHaveLength(9)
    subtitles.forEach((text) => {
      expect(text.length).toBeLessThanOrEqual(70)
      expect(text.endsWith('.')).toBe(true)
    })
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

  it('a aba interna ativa não muda peso nem tamanho da fonte', () => {
    const active = gallery.match(/\.gallery-tabs button\.active \{([^}]*)\}/)[1]
    expect(active).not.toMatch(/font-weight|font-size/)
    expect(gallery.match(/\.gallery-tabs button \{([^}]*)\}/)[1]).toMatch(/font-weight: 500/)
  })
})
