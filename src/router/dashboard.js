// src/router/dashboard.js

// Layouts
import DefaultLayout from '../layouts/DefaultLayout.vue'

// Views do Dashboard
import Calendario from '../views/pages/calendario.vue'
import ResumoView from '../views/pages/ResumoView.vue'
import PatientsListView from '../views/pages/pacientes/PatientsListView.vue'
import CreatePatientView from '../views/pages/pacientes/CreatePatientView.vue'
import PatientDetailView from '../views/pages/pacientes/PatientDetailView.vue'
import AppointmentsView from '../views/pages/atendimentos/AppointmentsView.vue'
import { useAttendanceSessionStore } from '@/stores/attendanceSession'
import AnamnesesListView from '../views/pages/anamneses/AnamnesesListView.vue'
import BirthdayPatientsView from '../views/pages/resumo/BirthdayPatientsView.vue'


import MessagesTab from '../views/pages/marketing/pages/MessagesTab.vue'
import TemplatesTab from '../views/pages/marketing/pages/TemplatesTab.vue'
import ConnectionTab from '../views/pages/marketing/pages/ConnectionTab.vue'
import LogsTab from '../views/pages/marketing/pages/LogsTab.vue'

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
        meta: { title: 'Calendário', layout: { noPadding: true } },
      },
      {
        path: '',
        name: 'resumo-dashboard',
        component: ResumoView,
        meta: { title: 'Visão Geral' },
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
        meta: { title: 'Assinatura', feature: 'subscription' }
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
        meta: { title: 'Pacientes' },
      },
      {
        path: 'pacientes/novo',
        name: 'novo-paciente',
        component: CreatePatientView,
        meta: { title: 'Novo Paciente' },
      },
      {
        path: 'pacientes/anamnese/:id',
        redirect: to => `/pacientes/${to.params.id}/anamnese`
      },
      {
        path: 'pacientes/:id/:tab?',
        name: 'detalhes-paciente',
        component: PatientDetailView,
        meta: { title: 'Detalhes do Paciente' },
        props: true
      },
      {
        path: 'procedimentos',
        name: 'procedimentos',
        component: () => import('../views/pages/procedimentos/ProceduresListView.vue'),
        meta: { title: 'Procedimentos' },
      },
      {
        path: 'financeiro',
        name: 'financeiro-resumo',
        component: () => import('../views/pages/financeiro/FinanceiroResumoView.vue'),
        meta: { title: 'Financeiro' },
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
        meta: { title: 'Contas a Receber' },
      },
      {
        path: 'financeiro/pagar',
        name: 'financeiro-a-pagar',
        component: () => import('../views/pages/financeiro/FinanceiroContasView.vue'),
        props: { tipo: 'PAYABLE' },
        meta: { title: 'Contas a Pagar' },
      },
      {
        path: 'financeiro/caixa',
        name: 'financeiro-caixa',
        component: () => import('../views/pages/financeiro/FinanceiroCaixaView.vue'),
        meta: { title: 'Caixa' },
      },
      {
        path: 'ajuda',
        name: 'ajuda',
        component: () => import('../views/pages/ajuda/AjudaView.vue'),
        meta: { title: 'Tutoriais e ajuda' },
      },
      {
        path: 'atendimentos',
        name: 'atendimentos',
        component: AppointmentsView,
        meta: { title: 'Atendimentos' },
      },
      {
        path: 'atendimentos/:appointmentId/patient/:patientId',
        name: 'atendimento-em-andamento',
        // A tela em si vive no AttendanceHost (DefaultLayout) para poder ser
        // minimizada sem desmontar. Esta rota só abre/restaura a sessão.
        // Ver docs/atendimento.md#minimizar-o-atendimento
        component: () => import('../views/pages/atendimentos/AttendanceRouteView.vue'),
        meta: { title: 'Em Atendimento', layout: { noPadding: true, fullscreen: true } },
        beforeEnter: (to, from) => {
          useAttendanceSessionStore().open(to.params, from)
        },
      },
      {
        path: 'marketing/mensagens',
        name: 'marketing-mensagens',
        component: MessagesTab,
        meta: { title: 'Mensagens Automáticas' },
      },
      {
        path: 'marketing/modelos',
        name: 'marketing-modelos',
        component: TemplatesTab,
        meta: { title: 'Modelos de Mensagem' },
      },
      {
        path: 'marketing/conexao',
        name: 'marketing-conexao',
        component: ConnectionTab,
        meta: { title: 'Conexão WhatsApp' },
      },
      {
        path: 'marketing/chat',
        name: 'marketing-chat',
        component: () => import('../views/pages/marketing/pages/ChatView.vue'),
        meta: { title: 'Chat', layout: { noPadding: true } },
      },
      {
        // Só quem tem `chat.debug` (dono) vê o conteúdo: a própria tela confere a permissão.
        path: 'marketing/chat/depuracao',
        name: 'marketing-chat-debug',
        component: () => import('../views/pages/marketing/pages/ChatDebugView.vue'),
        meta: { title: 'Depuração do chat' },
      },
      {
        path: 'marketing/logs',
        name: 'marketing-logs',
        component: LogsTab,
        meta: { title: 'Histórico de Envios' },
      },
      {
        path: 'workflows',
        name: 'workflows-list',
        component: () => import('../views/pages/workflows/WorkflowsListView.vue'),
        meta: { title: 'Workflows' },
      },
      {
        path: 'workflows/execucoes',
        name: 'workflow-runs',
        component: () => import('../views/pages/workflows/WorkflowRunsView.vue'),
        meta: { title: 'Execuções de workflows' },
      },
      {
        path: 'workflows/:id',
        name: 'workflow-editor',
        component: () => import('../views/pages/workflows/WorkflowEditor.vue'),
        meta: { title: 'Editor de Workflow', layout: { noPadding: true, fullscreen: true } },
      },
      {
        path: 'anamneses',
        name: 'anamneses-list',
        component: AnamnesesListView,
        meta: { title: 'Anamneses' },
      },
      {
        path: 'termos',
        name: 'termos-list',
        component: () => import('../views/pages/termos/ConsentTermsListView.vue'),
        meta: { title: 'Termos' },
      },
      {
        path: 'galeria',
        name: 'galeria-clinica',
        component: () => import('../views/pages/galeria/ClinicGalleryView.vue'),
        meta: { title: 'Galeria' },
      },
      {
        path: 'aniversariantes',
        name: 'aniversariantes',
        component: BirthdayPatientsView,
        meta: { title: 'Aniversariantes do Mês', layout: { noPadding: true } },
      },

      // ─── Estoque v2 ───────────────────────────────────────────────────────
      {
        path: 'estoque',
        name: 'estoque-dashboard',
        component: () => import('../views/pages/estoque/EstoqueDashboardView.vue'),
        meta: { title: 'Estoque' },
      },
      {
        path: 'estoque/produtos',
        name: 'estoque-produtos',
        component: () => import('../views/pages/estoque/ProdutosListView.vue'),
        meta: { title: 'Produtos — Estoque' },
      },
      {
        path: 'estoque/produtos/:id',
        name: 'estoque-produto-detalhe',
        component: () => import('../views/pages/estoque/ProdutoDetailView.vue'),
        meta: { title: 'Detalhe do Produto' },
        props: true,
      },
      {
        path: 'estoque/lotes',
        name: 'estoque-lotes',
        component: () => import('../views/pages/estoque/LotesListView.vue'),
        meta: { title: 'Lotes — Estoque' },
      },
      {
        path: 'estoque/movimentacoes',
        name: 'estoque-movimentacoes',
        component: () => import('../views/pages/estoque/MovimentacoesView.vue'),
        meta: { title: 'Movimentações — Estoque' },
      },
      {
        path: 'estoque/kits',
        name: 'estoque-kits',
        component: () => import('../views/pages/estoque/KitsListView.vue'),
        meta: { title: 'Kits de Procedimento' },
      },
    ],
  },
]

export default dashboardRoutes
