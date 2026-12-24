/**
 * ESPELHO do catálogo da API (api-clinic/src/v2/acesso/permissions/permissions.catalog.ts).
 * Não edite à mão: altere a API e copie o bloco do catálogo para cá. O teste
 * tests/permissions-catalog-parity.spec.ts falha se os dois divergirem.
 *
 * O frontend usa o catálogo só para rótulos, tipos e para esconder o que o
 * membro não pode. Quem barra de verdade é a API. Ver docs/permissoes.md.
 */

export const PERMISSION_SCOPES = ['none', 'own', 'unit', 'all'] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];
export type GrantedScope = Exclude<PermissionScope, 'none'>;

export const SCOPE_LABELS: Record<PermissionScope, string> = {
  none: 'Sem acesso',
  own: 'Só os próprios',
  unit: 'Só das unidades do membro',
  all: 'Toda a clínica',
};

interface ActionDefinition {
  readonly label: string;
  readonly description: string;
  readonly denied: string;
  readonly scoped: boolean;
}

interface ModuleDefinition {
  readonly label: string;
  readonly description: string;
  readonly actions: Readonly<Record<string, ActionDefinition>>;
}

const a = (label: string, description: string, denied: string, scoped = false): ActionDefinition => ({ label, description, denied, scoped });

export const PERMISSION_CATALOG = {
  resumo: {
    label: 'Resumo',
    description: 'Painel inicial com indicadores da clínica.',
    actions: {
      view: a('Ver o painel', 'Abre o Resumo com agenda do dia e indicadores.', 'ver o painel de resumo'),
      financeiro: a('Ver valores no painel', 'Mostra faturamento e valores nos cards do Resumo.', 'ver os valores financeiros do painel'),
    },
  },
  agenda: {
    label: 'Agenda',
    description: 'Calendário e bloqueios de horário.',
    actions: {
      view: a('Ver agenda', 'Vê os atendimentos no calendário.', 'ver a agenda', true),
      bloqueios_view: a('Ver bloqueios', 'Vê bloqueios de horário dos profissionais.', 'ver os bloqueios de agenda', true),
      bloqueios_manage: a('Criar e editar bloqueios', 'Cria, altera e remove bloqueios de horário.', 'alterar bloqueios de agenda', true),
    },
  },
  atendimentos: {
    label: 'Atendimentos',
    description: 'Agendamentos e atendimentos dos pacientes.',
    actions: {
      view: a('Ver atendimentos', 'Lista e abre os atendimentos.', 'ver os atendimentos', true),
      create: a('Agendar', 'Cria novos agendamentos.', 'agendar atendimentos'),
      edit: a('Editar', 'Altera dados e status de um agendamento.', 'editar atendimentos', true),
      iniciar: a('Iniciar atendimento', 'Abre o atendimento em andamento do paciente.', 'iniciar atendimentos', true),
      finalizar: a('Finalizar atendimento', 'Conclui o atendimento e registra procedimentos e pagamento.', 'finalizar atendimentos', true),
      remarcar: a('Remarcar', 'Muda data e hora de um agendamento.', 'remarcar atendimentos', true),
      cancelar: a('Cancelar', 'Cancela agendamentos.', 'cancelar atendimentos', true),
      delete: a('Excluir', 'Apaga um agendamento.', 'excluir atendimentos', true),
    },
  },
  pacientes: {
    label: 'Pacientes',
    description: 'Cadastro de pacientes.',
    actions: {
      view: a('Ver pacientes', 'Vê a lista e os dados cadastrais dos pacientes.', 'ver os pacientes', true),
      create: a('Cadastrar', 'Cadastra novos pacientes.', 'cadastrar pacientes'),
      edit: a('Editar', 'Altera dados cadastrais e observações.', 'editar pacientes', true),
      delete: a('Excluir', 'Apaga pacientes.', 'excluir pacientes', true),
    },
  },
  prontuarios: {
    label: 'Prontuários',
    description: 'Evoluções clínicas, anexos e revisões.',
    actions: {
      view: a('Ver prontuário', 'Lê as evoluções clínicas do paciente.', 'ver prontuários', true),
      edit: a('Escrever evolução', 'Cria e altera evoluções e procedimentos do prontuário.', 'alterar prontuários', true),
      anexos: a('Anexos', 'Envia, baixa e remove anexos do prontuário.', 'mexer nos anexos do prontuário', true),
      refinar_ia: a('Refinar com IA', 'Usa a IA para melhorar a redação da evolução.', 'refinar prontuários com IA', true),
    },
  },
  anamneses: {
    label: 'Anamneses',
    description: 'Fichas de anamnese dos pacientes.',
    actions: {
      view: a('Ver anamneses', 'Lê as anamneses respondidas.', 'ver anamneses'),
      edit: a('Preencher e enviar', 'Preenche e envia anamneses aos pacientes.', 'preencher anamneses'),
    },
  },
  termos: {
    label: 'Termos de consentimento',
    description: 'Termos enviados e assinados pelos pacientes.',
    actions: {
      view: a('Ver termos', 'Vê termos enviados e assinados.', 'ver termos de consentimento'),
      edit: a('Enviar e gerenciar', 'Envia, reenvia e cancela termos.', 'enviar termos de consentimento'),
    },
  },
  galeria: {
    label: 'Galeria',
    description: 'Fotos e arquivos dos pacientes.',
    actions: {
      view: a('Ver galeria', 'Vê fotos e arquivos dos pacientes.', 'ver a galeria'),
      edit: a('Organizar', 'Envia, move e apaga arquivos e pastas.', 'alterar a galeria'),
    },
  },
  planejamento_facial: {
    label: 'Planejamento facial',
    description: 'Planejamentos faciais dos pacientes.',
    actions: {
      view: a('Ver planejamentos', 'Abre e baixa planejamentos.', 'ver planejamentos faciais'),
      edit: a('Criar e editar', 'Cria, edita, finaliza e importa planejamentos.', 'alterar planejamentos faciais'),
    },
  },
  orcamentos: {
    label: 'Orçamentos',
    description: 'Orçamentos dos pacientes.',
    actions: {
      view: a('Ver orçamentos', 'Abre e baixa orçamentos.', 'ver orçamentos'),
      edit: a('Criar e editar', 'Cria, edita, envia e importa orçamentos.', 'alterar orçamentos'),
      delete: a('Excluir', 'Apaga orçamentos.', 'excluir orçamentos'),
    },
  },
  procedimentos: {
    label: 'Procedimentos',
    description: 'Catálogo de procedimentos da clínica.',
    actions: {
      view: a('Ver procedimentos', 'Vê o catálogo de procedimentos.', 'ver procedimentos'),
      edit: a('Criar e editar', 'Cria e altera procedimentos.', 'alterar procedimentos'),
      delete: a('Excluir', 'Apaga procedimentos.', 'excluir procedimentos'),
    },
  },
  financeiro: {
    label: 'Financeiro',
    description: 'Contas a receber, a pagar e caixa.',
    actions: {
      view: a('Ver financeiro', 'Abre resumo, contas a receber, a pagar e caixa.', 'ver o financeiro'),
      valores: a('Ver valores', 'Vê preços, custos e valores pagos em pacientes, atendimentos e relatórios.', 'ver valores financeiros'),
      create: a('Lançar contas', 'Cria contas e categorias.', 'lançar contas'),
      edit: a('Editar contas', 'Altera contas e categorias.', 'editar contas'),
      baixar: a('Registrar pagamento', 'Dá baixa em contas.', 'registrar pagamentos'),
      estornar: a('Estornar', 'Desfaz baixas registradas.', 'estornar pagamentos'),
      delete: a('Excluir contas', 'Apaga contas e categorias.', 'excluir contas'),
    },
  },
  estoque: {
    label: 'Estoque',
    description: 'Produtos, lotes, kits e movimentações.',
    actions: {
      view: a('Ver estoque', 'Vê produtos, lotes, kits, movimentações e alertas.', 'ver o estoque'),
      edit: a('Gerenciar itens', 'Cria e altera produtos, lotes e kits.', 'alterar o estoque'),
      baixa: a('Dar baixa', 'Registra saídas de estoque.', 'dar baixa no estoque'),
    },
  },
  marketing: {
    label: 'Marketing',
    description: 'Mensagens automáticas, modelos e WhatsApp.',
    actions: {
      view: a('Ver marketing', 'Vê mensagens, modelos e histórico de envios.', 'ver o marketing'),
      edit: a('Configurar mensagens', 'Cria modelos e configura mensagens automáticas.', 'configurar mensagens'),
      enviar: a('Enviar mensagens', 'Envia mensagens manuais pelo WhatsApp.', 'enviar mensagens'),
      conexao: a('Conexão do WhatsApp', 'Conecta e desconecta o WhatsApp da clínica.', 'gerenciar a conexão do WhatsApp'),
    },
  },
  chat: {
    label: 'Chat do WhatsApp',
    description: 'Conversas do WhatsApp da clínica dentro do sistema.',
    actions: {
      read: a('Ver conversas', 'Lê as conversas do WhatsApp da clínica.', 'ver as conversas do WhatsApp'),
      send: a('Responder', 'Envia mensagens e inicia conversas.', 'enviar mensagens pelo chat'),
      assign: a('Atender conversas', 'Assume, finaliza e reabre conversas; edita contato, tags do contato e notas.', 'atender conversas do chat'),
      media_download: a('Abrir arquivos', 'Abre fotos, áudios e documentos recebidos.', 'abrir arquivos do chat'),
      transfer: a('Transferir conversas de outros', 'Assume e transfere conversas que estão com outra pessoa.', 'transferir conversas de outras pessoas'),
      tags_manage: a('Gerenciar tags', 'Cria, renomeia e apaga tags do chat.', 'alterar as tags do chat'),
      quick_replies_manage: a('Gerenciar respostas rápidas', 'Cria, altera e apaga respostas rápidas.', 'alterar as respostas rápidas'),
      debug: a('Depuração', 'Abre a tela técnica de sincronização do chat.', 'abrir a depuração do chat'),
    },
  },
  funil: {
    label: 'Funil',
    description: 'Quadro com quem chamou a clínica e em que etapa está.',
    actions: {
      view: a('Ver o funil', 'Vê o quadro com as pessoas em cada etapa.', 'ver o funil'),
      edit: a('Mexer no funil', 'Liga o funil, move, cria e encerra cartões.', 'alterar o funil'),
    },
  },
  workflows: {
    label: 'Workflows',
    description: 'Automações da clínica.',
    actions: {
      view: a('Ver workflows', 'Vê automações e execuções.', 'ver os workflows'),
      edit: a('Gerenciar workflows', 'Cria, publica, ativa e cancela automações.', 'alterar workflows'),
    },
  },
  equipe: {
    label: 'Equipe',
    description: 'Membros da clínica e seus acessos.',
    actions: {
      view: a('Ver equipe', 'Vê os membros e convites da clínica.', 'ver a equipe'),
      invite: a('Convidar', 'Convida novos membros.', 'convidar membros'),
      remove: a('Remover', 'Remove membros e cancela convites.', 'remover membros'),
      change_role: a('Trocar cargo', 'Muda o cargo de um membro.', 'trocar o cargo de membros'),
      manage_permissions: a('Gerenciar cargos e permissões', 'Cria cargos e ajusta permissões de cada membro.', 'gerenciar cargos e permissões'),
    },
  },
  configuracoes: {
    label: 'Configurações',
    description: 'Dados e preferências da clínica.',
    actions: {
      geral: a('Dados da clínica', 'Altera nome, logo e dados da clínica.', 'alterar os dados da clínica'),
      horarios: a('Horários de funcionamento', 'Altera os horários de atendimento.', 'alterar horários de funcionamento'),
      unidades: a('Unidades', 'Cadastra e altera unidades de atendimento.', 'alterar unidades'),
      modelos: a('Modelos clínicos', 'Gerencia modelos de anamnese e de termos.', 'alterar modelos de anamnese e termos'),
      armazenamento: a('Armazenamento', 'Vê o uso de armazenamento da clínica.', 'ver o armazenamento'),
    },
  },
  auditoria: {
    label: 'Auditoria',
    description: 'Histórico de atividades da clínica.',
    actions: {
      view: a('Ver auditoria', 'Consulta o histórico de atividades.', 'ver o histórico de atividades'),
    },
  },
  assinatura: {
    label: 'Assinatura',
    description: 'Plano e pagamentos do ClinicaAI.',
    actions: {
      manage: a('Gerenciar assinatura', 'Vê e altera o plano, pagamentos e cancelamento.', 'gerenciar a assinatura'),
    },
  },
  retrospectiva: {
    label: 'Retrospectiva',
    description: 'Retrospectiva anual da clínica.',
    actions: {
      view: a('Ver retrospectiva', 'Abre a retrospectiva do ano.', 'ver a retrospectiva'),
    },
  },
  lia: {
    label: 'Lia',
    description: 'Assistente com IA. Cada ação dela respeita as demais permissões.',
    actions: {
      use: a('Usar a Lia', 'Conversa com a Lia e usa a busca global.', 'usar a Lia'),
      relatorios: a('Relatórios da Lia', 'Pede indicadores e relatórios à Lia.', 'pedir relatórios à Lia'),
    },
  },
} as const satisfies Readonly<Record<string, ModuleDefinition>>;

type Catalog = typeof PERMISSION_CATALOG;
export type PermissionModule = keyof Catalog;
export type PermissionKey = {
  [M in PermissionModule]: `${M & string}.${keyof Catalog[M]['actions'] & string}`;
}[PermissionModule];

export interface PermissionEntry {
  key: PermissionKey;
  module: PermissionModule;
  action: string;
  label: string;
  description: string;
  denied: string;
  scoped: boolean;
}

export const PERMISSION_ENTRIES: readonly PermissionEntry[] = Object.freeze(
  (Object.keys(PERMISSION_CATALOG) as PermissionModule[]).flatMap((module) => {
    const actions: Readonly<Record<string, ActionDefinition>> = PERMISSION_CATALOG[module].actions;
    return Object.entries(actions).map(([action, def]) => ({
      key: `${module}.${action}` as PermissionKey,
      module,
      action,
      label: def.label,
      description: def.description,
      denied: def.denied,
      scoped: def.scoped,
    }));
  }),
);

const ENTRY_BY_KEY: ReadonlyMap<string, PermissionEntry> = new Map(PERMISSION_ENTRIES.map((e) => [e.key, e]));
export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_ENTRIES.map((e) => e.key);

export const isPermissionKey = (value: unknown): value is PermissionKey => typeof value === 'string' && ENTRY_BY_KEY.has(value);
export const getPermissionEntry = (key: PermissionKey): PermissionEntry => {
  const entry = ENTRY_BY_KEY.get(key);
  if (!entry) throw new Error(`Permissão fora do catálogo: ${key}`);
  return entry;
};
export const isScopedPermission = (key: PermissionKey): boolean => getPermissionEntry(key).scoped;
export const isPermissionScope = (value: unknown): value is PermissionScope => typeof value === 'string' && (PERMISSION_SCOPES as readonly string[]).includes(value);

/**
 * Atos do profissional que atende. Só cargos de médico (`baseRole: 'medico'`),
 * que ocupam vaga do plano, podem receber estas permissões.
 */
export const DOCTOR_ONLY_KEYS: readonly PermissionKey[] = ['atendimentos.iniciar', 'atendimentos.finalizar', 'prontuarios.edit', 'prontuarios.anexos', 'prontuarios.refinar_ia', 'planejamento_facial.edit'];
export const isDoctorOnlyPermission = (key: string): boolean => (DOCTOR_ONLY_KEYS as readonly string[]).includes(key);

/** Versão do catálogo; deve ser igual à da API. */
export const PERMISSION_CATALOG_VERSION = 2;
