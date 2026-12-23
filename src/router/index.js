import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { checkPlanAccess, getRouteFeature } from '@/composables/usePlanAccess'
import { usePermissionsStore } from '@/stores/permissions'
import { permissionGuard } from '@/permissions/guard'
import { routeLoadFailed } from '@/services/routeLoadFailure'
import dashboardRoutes from './dashboard'
const AuthShell = () => import('../components/auth/AuthShell.vue')
const LoginView = () => import('../views/pages/autenticacao/LoginView.vue')
const RegisterView = () => import('../views/pages/autenticacao/RegisterView.vue')
const ClinicWizardView = () => import('../views/pages/onboarding/ClinicWizardView.vue')
const OAuthCallbackView = () => import('../views/pages/autenticacao/OAuthCallbackView.vue')
const InvitationView = () => import('../views/pages/autenticacao/InvitationView.vue')
const AnswerAnamnesisView = () => import('../views/public/AnswerAnamnesisView.vue')
const NotFoundView = () => import('../views/NotFoundView.vue')

const routes = [
  // Telas de acesso dentro da mesma casca (foto e layout fixos; só o formulário troca com transição suave).
  {
    path: '',
    component: AuthShell,
    children: [
      // O pai com path '' também casa com '/', então o redirect precisa ficar aqui dentro.
      { path: '', redirect: { name: 'login' } },
      { path: '/login', name: 'login', component: LoginView, meta: { public: true, title: 'Login' } },
      // Retorno do login com provedor externo (Google...). Ver docs/auth/OAUTH_PROVEDORES.md
      { path: '/auth/callback', name: 'oauth-callback', component: OAuthCallbackView, meta: { public: true, title: 'Conectando' } },
      {
        path: '/register',
        name: 'register',
        component: RegisterView,
        meta: { public: true, title: 'Cadastro' },
      },
      {
        path: '/r/:token',
        name: 'register-admin',
        component: RegisterView,
        meta: { public: true, title: 'Cadastro' },
      },
      {
        // Quem já tem conta aceita ou recusa o convite aqui (pede login na própria tela).
        path: '/convite/:token',
        name: 'invitation',
        component: InvitationView,
        meta: { public: true, title: 'Convite' },
      },
      {
        path: '/e/:token',
        name: 'register-employee',
        component: RegisterView,
        meta: { public: true, title: 'Cadastro' },
      },
    ],
  },
  {
    path: '/onboarding/clinic',
    name: 'clinic-wizard',
    component: ClinicWizardView,
    meta: { requiresAuth: true, anyMember: true, skipPermissionGuard: true, title: 'Configuração da Clínica' },
  },
  {
    path: '/anamnese/:token',
    name: 'answer-anamnesis',
    component: AnswerAnamnesisView,
    meta: { public: true, title: 'Responder Anamnese' },
  },
  {
    path: '/componentes',
    name: 'components-lab',
    component: () => import('../views/pages/ComponentesView.vue'),
    meta: { public: true, title: 'Componentes' },
  },
  {
    path: '/termo/:token',
    name: 'sign-consent-term',
    component: () => import('../views/public/SignConsentTermView.vue'),
    meta: { public: true, title: 'Assinar Termo' },
  },
  {
    path: '/termo/:token',
    name: 'sign-consent-term',
    component: () => import('../views/public/SignConsentTermView.vue'),
    meta: { public: true, title: 'Assinar Termo' },
  },
  // Legacy Redirect for internal app links
  {
    path: '/app/:pathMatch(.*)*',
    redirect: to => {
      const path = to.params.pathMatch ? `/${to.params.pathMatch}` : '/'
      return { path }
    }
  },
  {
    path: '/retrospectiva',
    name: 'retrospectiva',
    // Link antigo/compartilhável: abre a retrospectiva como camada sobre o painel.
    redirect: { name: 'resumo-dashboard', query: { retrospectiva: '1' } },
  },
  ...dashboardRoutes,
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: NotFoundView,
    meta: { title: 'Página não encontrada' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    } else {
      return { top: 0 }
    }
  },
})

// --- GUARDAS GLOBAIS (afterEach e beforeEach) ---

const activeSubscriptionStatuses = ['active', 'trialing', 'lifetime', 'past_due']

function hasActiveAccess(user) {
  const clinic = user?.clinic
  const planStatus = user?.planStatus
  if (!clinic) {
    return false
  }

  if (activeSubscriptionStatuses.includes(clinic.subscriptionStatus)) {
    return true
  }

  if (clinic.isTrialAccount && clinic.trialEndsAt) {
    return new Date(clinic.trialEndsAt) > new Date()
  }


  const planCode = String(planStatus?.plan || '').toLowerCase()
  const planDescription = String(planStatus?.planDescription || '').toLowerCase()
  const isLegacyLifetime = planCode === 'lifetime' || planDescription.includes('vital')

  if (isLegacyLifetime) {
    return true
  }
  return false
}

// Falha aqui é ignorada: o próprio router tenta de novo e trata o erro em onError.
function preloadRouteViews(to) {
  for (const record of to.matched || []) {
    const view = record.components?.default
    if (typeof view === 'function') Promise.resolve(view()).catch(() => {})
  }
}

router.beforeEach(async (to, from, next) => {
  const authStore = useAuthStore()
  let isAuthenticated = authStore.isAuthenticated
  let hasClinic = authStore.hasClinic
  const isSamePageQueryChange = to.path === from.path && to.name === from.name
  // Minimizar/voltar ao atendimento não muda a identidade: não refaz o /me a cada troca.
  const isAttendanceToggle = Boolean(authStore.user) && (to.name === 'atendimento-em-andamento' || from.name === 'atendimento-em-andamento')

  if ((to.name === 'login' || to.name === 'register') && isAuthenticated) {
    return next({ name: 'resumo-dashboard' })
  }

  if (to.meta.public) {
    return next()
  }

  if (to.meta.requiresAuth && !isAuthenticated) {
    return next({ name: 'login', query: { redirect: to.fullPath } })
  }

  if (to.meta.requiresAuth && !to.meta.public) {
    if (isAuthenticated && !isSamePageQueryChange && !isAttendanceToggle) {
      // Baixa a tela enquanto confere a conta, em vez de uma coisa depois da outra.
      preloadRouteViews(to)
      await authStore.fetchUser()
      isAuthenticated = authStore.isAuthenticated
      hasClinic = authStore.hasClinic
    }

    if (!isAuthenticated) return next({ name: 'login', query: { redirect: to.fullPath } })

    // Sem perfil em cache não é possível decidir onboarding/plano durante uma falha.
    // App.vue mostra a recuperação sem montar conteúdo protegido até obter a identidade.
    if (!authStore.user && authStore.sessionValidationUnavailable) return next()

    if (isAuthenticated && !hasClinic) {
      if (to.name !== 'clinic-wizard') {
        return next({ name: 'clinic-wizard' })
      }
    }

    if (isAuthenticated && hasClinic) {
      const hasActiveSubscription = hasActiveAccess(authStore.user)

      if (to.name === 'clinic-wizard') {
        // Retorno do checkout (?payment=success): mostra a tela de sucesso do
        // onboarding mesmo com a assinatura já ativa/em teste.
        if (hasActiveSubscription && to.query.payment !== 'success') {
          return next({ name: 'resumo-dashboard' })
        }
        return next()
      }

      if (!hasActiveSubscription) {
        return next({ name: 'clinic-wizard' })
      }

      const requiredFeature = getRouteFeature(to.name)
      if (requiredFeature) {
        const clinicPlan = authStore.user?.clinic?.plan || 'basic'
        const hasAccess = checkPlanAccess(clinicPlan, requiredFeature)

        if (!hasAccess) {
          if (from.name && from.name !== to.name) {
            return next(false)
          }
          return next({ name: 'resumo-dashboard' })
        }
      }

      // Permissão do cargo (soma-se ao plano: precisa dos dois). Ver docs/permissoes.md.
      const decision = await permissionGuard(to, router, usePermissionsStore())
      if (decision !== true) {
        if (from.name && from.name !== to.name && typeof decision === 'object' && 'name' in decision && decision.name === from.name) return next(false)
        return next(decision)
      }
    }
  }

  next()
})






// Depois da primeira tela, baixa em segundo plano as mais usadas do menu, uma por vez,
// para a troca de tela continuar imediata. Respeita economia de dados e conexão muito lenta.
const MAIN_ROUTES = ['resumo-dashboard', 'calendario', 'pacientes', 'atendimentos']
let mainViewsRequested = false

async function preloadMainViews() {
  const connection = navigator.connection
  if (connection?.saveData || /2g|3g/.test(connection?.effectiveType || '')) return
  for (const name of MAIN_ROUTES) {
    const view = router.getRoutes().find((route) => route.name === name)?.components?.default
    if (typeof view === 'function') await Promise.resolve(view()).catch(() => {})
  }
}

router.afterEach((to, _from, failure) => {
  if (failure) return
  routeLoadFailed.value = false
  if (mainViewsRequested || !to.meta?.requiresAuth) return
  mainViewsRequested = true
  setTimeout(preloadMainViews, 4000)
})

router.onError((error, to) => {
  if (
    // Chrome, Firefox, Safari e folha de estilo da tela, nesta ordem.
    /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/.test(error?.message || '')
  ) {
    if (!to?.path) {
      window.location.reload()
      return
    }

    // Prevent infinite reload loop if the error persists
    const targetPath = to.fullPath
    const storageKey = `router-reload:${targetPath}`
    const lastReload = sessionStorage.getItem(storageKey)
    const now = Date.now()

    if (!lastReload || now - parseInt(lastReload) > 10000) {
      sessionStorage.setItem(storageKey, now.toString())
      window.location.assign(targetPath)
    } else {
      console.error('Too many reloads detected for path:', targetPath)
      routeLoadFailed.value = true
    }
  }
})

export default router
