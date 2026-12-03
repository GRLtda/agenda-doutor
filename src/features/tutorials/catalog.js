// Numbering follows the supplied production list. Lesson 24 has not been supplied.
export const TUTORIAL_MODULES = [
  {
    id: 'comecando',
    number: 1,
    title: 'Começando',
    icon: 'Compass',
    description: 'Conheça o Agenda Doutor e prepare sua conta para começar.',
    lessons: [
      ['01', 'Primeiros passos e navegação'],
      ['02', 'Configuração inicial, perfil e assinatura'],
    ],
  },
  {
    id: 'agenda',
    number: 2,
    title: 'Agenda',
    icon: 'CalendarDays',
    description: 'Organize seus horários e acompanhe os agendamentos da clínica.',
    lessons: [
      ['03', 'Calendário'],
      ['04', 'Criando agendamentos'],
      ['05', 'Gerenciando agendamentos e bloqueios'],
    ],
  },
  {
    id: 'atendimentos',
    number: 3,
    title: 'Atendimentos',
    icon: 'Stethoscope',
    description: 'Do início ao fechamento, acompanhe cada etapa do atendimento.',
    lessons: [
      ['06', 'Lista de atendimentos'],
      ['07', 'Prontuário durante o atendimento'],
      ['08', 'Procedimentos, anexos e fechamento'],
    ],
  },
  {
    id: 'pacientes',
    number: 4,
    title: 'Pacientes e prontuário',
    icon: 'UsersRound',
    description: 'Mantenha cadastros, documentos e histórico em um só lugar.',
    lessons: [
      ['09', 'Cadastro e busca de pacientes'],
      ['10', 'Ficha completa do paciente'],
      ['11', 'Anamneses: modelos e envio ao paciente'],
      ['12', 'Anamneses: respostas e documentos'],
      ['13', 'Termos de consentimento'],
      ['14', 'Orçamentos'],
      ['15', 'Planejamento facial'],
    ],
  },
  {
    id: 'financeiro',
    number: 5,
    title: 'Procedimentos e financeiro',
    icon: 'WalletCards',
    description: 'Cadastre procedimentos e acompanhe o financeiro da clínica.',
    lessons: [
      ['16', 'Cadastro de procedimentos'],
      ['17', 'Resumo financeiro'],
      ['18', 'Contas a receber, pagar e caixa'],
    ],
  },
  {
    id: 'automacao',
    number: 6,
    title: 'Automação e marketing',
    icon: 'Workflow',
    description: 'Conecte o WhatsApp e conheça as automações do Agenda Doutor.',
    lessons: [
      ['19', 'Conexão com WhatsApp'],
      ['20', 'Modelos e mensagens automáticas'],
      ['21', 'Histórico de mensagens'],
      ['22', 'Workflows: criando automações'],
      ['23', 'Workflows: editor de fluxo'],
    ],
  },
  {
    id: 'estoque',
    number: 7,
    title: 'Estoque',
    icon: 'Package',
    description: 'Acompanhe produtos, movimentações e consumo nos atendimentos.',
    lessons: [
      ['25', 'Visão geral e produtos'],
      ['26', 'Lotes e movimentações'],
      ['27', 'Kits e consumo no atendimento'],
    ],
  },
  {
    id: 'configuracoes',
    number: 8,
    title: 'Configurações e equipe',
    icon: 'Settings2',
    description: 'Ajuste o funcionamento da clínica e organize sua equipe.',
    lessons: [
      ['28', 'Identidade da clínica e regras operacionais'],
      ['29', 'Horário de funcionamento'],
      ['30', 'Membros da equipe'],
      ['31', 'Modelos clínicos'],
      ['32', 'Auditoria, perfil e segurança'],
    ],
  },
  {
    id: 'lia',
    number: 9,
    title: 'Lia',
    icon: 'Sparkles',
    description: 'Conheça sua assistente e descubra como usá-la na rotina.',
    lessons: [
      ['33', 'Conhecendo a Lia'],
      ['34', 'Usando a Lia na rotina'],
    ],
  },
].map((module) => ({
  ...module,
  lessons: module.lessons.map(([id, title]) => ({
    id,
    title,
    moduleId: module.id,
    moduleTitle: module.title,
  })),
}))

export const TUTORIAL_LESSONS = TUTORIAL_MODULES.flatMap((module) => module.lessons)
export const normalizeSearch = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export function searchTutorials(query) {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean)
  return TUTORIAL_LESSONS.filter((lesson) => {
    const text = normalizeSearch(`${lesson.id} ${lesson.title} ${lesson.moduleTitle}`)
    return terms.every((term) => text.includes(term))
  })
}
