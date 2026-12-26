// src/router/dashboard.js

// Layouts
const DefaultLayout = () => import('../layouts/DefaultLayout.vue')

// Views do Dashboard
const Calendario = () => import('../views/pages/calendario.vue')
const ResumoView = () => import('../views/pages/ResumoView.vue')
const PatientsListView = () => import('../views/pages/pacientes/PatientsListView.vue')
const CreatePatientView = () => import('../views/pages/pacientes/CreatePatientView.vue')
const PatientDetailView = () => import('../views/pages/pacientes/PatientDetailView.vue')
const AppointmentsView = () => import('../views/pages/atendimentos/AppointmentsView.vue')
import { useAttendanceSessionStore } from '@/stores/attendanceSession'
const AnamnesesListView = () => import('../views/pages/anamneses/AnamnesesListView.vue')
const BirthdayPatientsView = () => import('../views/pages/resumo/BirthdayPatientsView.vue')


const MessagesTab = () => import('../views/pages/marketing/pages/MessagesTab.vue')
const TemplatesTab = () => import('../views/pages/marketing/pages/TemplatesTab.vue')
const ConnectionTab = () => import('../views/pages/marketing/pages/ConnectionTab.vue')
const LogsTab = () => import('../views/pages/marketing/pages/LogsTab.vue')

// Toda rota declara a permissão que exige (`permission`, `permissionsAny`) ou
// `anyMember: true`. O guard do router barra e redireciona; o teste
// tests/permissions-router.spec.ts falha se alguma rota ficar sem declaração.
// Ver docs/permissoes.md.
const dashboardRoutes = [
  {
    path: '/',
    component: DefaultLayout,
    meta: { requiresAuth: true },
    children: [
      {
        path: 'calendario',
        name: 'calendario',
        component: Calendario,
        meta: { permission: 'agenda.view', title: 'Calendário', layout: { noPadding: true } },
      },
      {
        path: '',
        name: 'resumo-dashboard',
        component: ResumoView,
        meta: { permission: 'resumo.view', title: 'Resumo' },
      },
      {
        path: 'configuracoes',
        name: 'configuracoes',
        redirect: (to) => ({
          name: 'resumo-dashboard',
          query: {
            ...to.query,
            settings: '1',
          },
        }),
      },
      {
        path: 'assinatura',
        name: 'subscription',
        redirect: (to) => ({
          name: 'resumo-dashboard',
          query: {
            ...to.query,
            profile: '1',
            profileTab: 'subscription',
            settings: undefined,
            tab: undefined,
          },
        }),
        meta: { permission: 'assinatura.manage', title: 'Assinatura', feature: 'subscription' }
      },
      {
        path: 'perfil',
        name: 'perfil',
        redirect: (to) => ({
          name: 'resumo-dashboard',
          query: {
            ...to.query,
            profile: '1',
            settings: undefined,
            tab: undefined,
          },
        }),
      },

      {
        path: 'pacientes',
        name: 'pacientes',
        component: PatientsListView,
        meta: { permission: 'pacientes.view', title: 'Pacientes' },
      },
      {
        path: 'pacientes/novo',
        name: 'novo-paciente',
        component: CreatePatientView,
        meta: { permission: 'pacientes.create', title: 'Novo Paciente' },
      },
      {
        path: 'pacientes/anamnese/:id',
        redirect: to => `/pacientes/${to.params.id}/anamnese`
      },
      {
        path: 'pacientes/:id/:tab?',
        name: 'detalhes-paciente',
        component: PatientDetailView,
        meta: { permission: 'pacientes.view', title: 'Detalhes do Paciente' },
        props: true
      },
      {
        path: 'procedimentos',
        name: 'procedimentos',
        component: () => import('../views/pages/procedimentos/ProceduresListView.vue'),
        meta: { permission: 'procedimentos.view', title: 'Procedimentos' },
      },
      {
        path: 'financeiro',
        name: 'financeiro-resumo',
        component: () => import('../views/pages/financeiro/FinanceiroResumoView.vue'),
        meta: { permission: 'financeiro.view', title: 'Financeiro' },
      },
      {
        path: 'financeiro/a-receber',
        redirect: to => ({ name: 'financeiro-a-receber', query: to.query }),
      },
      {
        path: 'financeiro/a-pagar',
        redirect: to => ({ name: 'financeiro-a-pagar', query: to.query }),
      },
      {
        path: 'financeiro/receber',
        name: 'financeiro-a-receber',
        component: () => import('../views/pages/financeiro/FinanceiroContasView.vue'),
        props: { tipo: 'RECEIVABLE' },
        meta: { permission: 'financeiro.view', title: 'Contas a Receber' },
      },
      {
        path: 'financeiro/pagar',
        name: 'financeiro-a-pagar',
        component: () => import('../views/pages/financeiro/FinanceiroContasView.vue'),
        props: { tipo: 'PAYABLE' },
        meta: { permission: 'financeiro.view', title: 'Contas a Pagar' },
      },
      {
        path: 'financeiro/caixa',
        name: 'financeiro-caixa',
        component: () => import('../views/pages/financeiro/FinanceiroCaixaView.vue'),
        meta: { permission: 'financeiro.view', title: 'Caixa' },
      },
      {
        path: 'ajuda',
        name: 'ajuda',
        component: () => import('../views/pages/ajuda/AjudaView.vue'),
        meta: { anyMember: true, title: 'Tutoriais e ajuda' },
      },
      {
        path: 'atendimentos',
        name: 'atendimentos',
        component: AppointmentsView,
        meta: { permission: 'atendimentos.view', title: 'Atendimentos' },
      },
      {
        path: 'atendimentos/:appointmentId/patient/:patientId',
        name: 'atendimento-em-andamento',
        // A tela em si vive no AttendanceHost (DefaultLayout) para poder ser
        // minimizada sem desmontar. Esta rota só abre/restaura a sessão.
        // Ver docs/atendimento.md#minimizar-o-atendimento
        component: () => import('../views/pages/atendimentos/AttendanceRouteView.vue'),
        meta: { permission: 'atendimentos.iniciar', title: 'Em Atendimento', layout: { noPadding: true, fullscreen: true } },
        beforeEnter: (to, from) => {
          useAttendanceSessionStore().open(to.params, from)
        },
      },
      {
        path: 'marketing/mensagens',
        name: 'marketing-mensagens',
        component: MessagesTab,
        meta: { permission: 'marketing.view', title: 'Mensagens Automáticas' },
      },
      {
        path: 'marketing/modelos',
        name: 'marketing-modelos',
        component: TemplatesTab,
        meta: { permission: 'marketing.view', title: 'Modelos de Mensagem' },
      },
      {
        path: 'marketing/conexao',
        name: 'marketing-conexao',
        component: ConnectionTab,
        meta: { permission: 'marketing.conexao', title: 'Conexão WhatsApp' },
      },
      {
        path: 'marketing/chat',
        name: 'marketing-chat',
        component: () => import('../views/pages/marketing/pages/ChatView.vue'),
        meta: { permission: 'chat.read', title: 'Chat', layout: { noPadding: true } },
      },
      {
        path: 'marketing/chat/depuracao',
        name: 'marketing-chat-debug',
        component: () => import('../views/pages/marketing/pages/ChatDebugView.vue'),
        meta: { permission: 'chat.debug', title: 'Depuração do chat' },
      },
      {
        path: 'marketing/funil',
        name: 'marketing-funil',
        component: () => import('../views/pages/marketing/pages/FunnelView.vue'),
        meta: { permission: 'funil.view', title: 'Funil' },
      },
      {
        path: 'marketing/logs',
        name: 'marketing-logs',
        component: LogsTab,
        meta: { permission: 'marketing.view', title: 'Histórico de Envios' },
      },
      {
        path: 'workflows',
        name: 'workflows-list',
        component: () => import('../views/pages/workflows/WorkflowsListView.vue'),
        meta: { permission: 'workflows.view', title: 'Workflows' },
      },
      {
        path: 'workflows/execucoes',
        name: 'workflow-runs',
        component: () => import('../views/pages/workflows/WorkflowRunsView.vue'),
        meta: { permission: 'workflows.view', title: 'Execuções de workflows' },
      },
      {
        path: 'workflows/:id',
        name: 'workflow-editor',
        component: () => import('../views/pages/workflows/WorkflowEditor.vue'),
        meta: { permission: 'workflows.view', title: 'Editor de Workflow', layout: { noPadding: true, fullscreen: true } },
      },
      {
        path: 'anamneses',
        name: 'anamneses-list',
        component: AnamnesesListView,
        meta: { permission: 'anamneses.view', title: 'Anamneses' },
      },
      {
        path: 'termos',
        name: 'termos-list',
        component: () => import('../views/pages/termos/ConsentTermsListView.vue'),
        meta: { permission: 'termos.view', title: 'Termos' },
      },
      {
        path: 'galeria',
        name: 'galeria-clinica',
        component: () => import('../views/pages/galeria/ClinicGalleryView.vue'),
        meta: { permission: 'galeria.view', title: 'Galeria' },
      },
      {
        path: 'aniversariantes',
        name: 'aniversariantes',
        component: BirthdayPatientsView,
        meta: { permission: 'pacientes.view', title: 'Aniversariantes do Mês', layout: { noPadding: true } },
      },

      // ─── Permissões (docs/permissoes.md) ────────────────────────────────────
      {
        path: 'sem-acesso',
        name: 'sem-acesso',
        component: () => import('../views/pages/permissoes/SemAcessoView.vue'),
        meta: { anyMember: true, skipPermissionGuard: true, title: 'Sem acesso' },
      },

      // ─── Estoque v2 ───────────────────────────────────────────────────────
      {
        path: 'estoque',
        name: 'estoque-dashboard',
        component: () => import('../views/pages/estoque/EstoqueDashboardView.vue'),
        meta: { permission: 'estoque.view', title: 'Estoque' },
      },
      {
        path: 'estoque/produtos',
        name: 'estoque-produtos',
        component: () => import('../views/pages/estoque/ProdutosListView.vue'),
        meta: { permission: 'estoque.view', title: 'Produtos — Estoque' },
      },
      {
        path: 'estoque/produtos/:id',
        name: 'estoque-produto-detalhe',
        // A mesma tela da lista, com o produto já aberto ao lado.
        component: () => import('../views/pages/estoque/ProdutosListView.vue'),
        meta: { permission: 'estoque.view', title: 'Produtos — Estoque' },
      },
      {
        path: 'estoque/lotes',
        name: 'estoque-lotes',
        component: () => import('../views/pages/estoque/LotesListView.vue'),
        meta: { permission: 'estoque.view', title: 'Lotes — Estoque' },
      },
      {
        path: 'estoque/movimentacoes',
        name: 'estoque-movimentacoes',
        component: () => import('../views/pages/estoque/MovimentacoesView.vue'),
        meta: { permission: 'estoque.view', title: 'Movimentações — Estoque' },
      },
      {
        path: 'estoque/kits',
        name: 'estoque-kits',
        component: () => import('../views/pages/estoque/KitsListView.vue'),
        meta: { permission: 'estoque.view', title: 'Kits de Procedimento' },
      },
    ],
  },
]

export default dashboardRoutes
