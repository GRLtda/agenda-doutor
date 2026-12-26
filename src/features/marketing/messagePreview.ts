// Texto de um modelo como o paciente recebe: os campos entre chaves viram dados de exemplo.
const day = (offset: number) => { const date = new Date(); date.setDate(date.getDate() + offset); return date.toLocaleDateString('pt-BR') }

/** Os valores de exemplo de cada campo. A consulta do exemplo é amanhã às 14:30. */
export const sampleValues = (clinicName: string): Record<string, string> => ({
  '{paciente}': 'Marina Souza',
  '{primeiro_nome}': 'Marina',
  '{apelido}': 'Mari',
  '{nome_medico}': 'Dra. Ana Martins',
  '{clinica}': clinicName,
  '{data_consulta}': day(1),
  '{hora_consulta}': '14:30',
  '{endereco_clinica}': 'Rua das Flores, 123 - Centro',
  '{link_anamnese}': 'clinica.app/anamnese',
  '{link_termos}': 'clinica.app/termos',
  '{link_termo}': 'clinica.app/termos',
  '{orcamento_nome}': 'Plano facial completo',
  '{orcamento_codigo}': 'A1B2C3D4',
  '{orcamento_total}': 'R$ 1.850,00',
  '{orcamento_procedimentos}': '- Limpeza de pele - R$ 250,00\n- Botox facial - R$ 1.600,00',
  '{orcamento_validade}': day(30),
  '{orcamento_observacoes}': 'Valores sujeitos à avaliação presencial.',
})

export interface MessageTemplate {
  _id: string; name: string; title?: string; content?: string; footer?: string; tags?: string[]; updatedAt?: string
  interactive?: { enabled?: boolean; buttons?: { displayText: string }[] }
  usages?: { source: string; id: string; type?: string; name: string; isActive: boolean }[]
}

/** { title, content, footer, buttons } prontos para o balão. */
export function sampleMessage(template: MessageTemplate, clinicName: string) {
  const values = sampleValues(clinicName)
  const fill = (text = '') => text.replace(/{[a-zA-Z_]+}/g, field => values[field] ?? field)
  return {
    title: fill(template.title),
    content: fill(template.content),
    footer: fill(template.footer),
    buttons: template.interactive?.enabled ? (template.interactive.buttons || []).map(({ displayText }) => displayText) : [],
  }
}

const FIELD_NAMES: Record<string, string> = {
  '{paciente}': 'Nome completo', '{primeiro_nome}': 'Primeiro nome', '{apelido}': 'Apelido', '{nome_medico}': 'Profissional', '{clinica}': 'Clínica',
  '{data_consulta}': 'Data', '{hora_consulta}': 'Horário', '{endereco_clinica}': 'Endereço', '{link_anamnese}': 'Link da anamnese', '{link_termos}': 'Link do termo', '{link_termo}': 'Link do termo',
  '{orcamento_nome}': 'Orçamento', '{orcamento_codigo}': 'Código do orçamento', '{orcamento_total}': 'Total do orçamento', '{orcamento_procedimentos}': 'Itens do orçamento', '{orcamento_validade}': 'Validade do orçamento', '{orcamento_observacoes}': 'Observações do orçamento',
}
/** Nome do campo para a pessoa; campo novo da API aparece como veio. */
export const fieldName = (field: string) => FIELD_NAMES[field] || field
