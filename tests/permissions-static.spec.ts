/**
 * Varredura estática e paridade de catálogo:
 * - o catálogo do front é idêntico ao da API;
 * - nenhum `.vue/.ts/.js` volta a decidir acesso por cargo (`user?.role === ...`);
 * - telas-chave mantêm as guardas das ações sensíveis;
 * - tela de permissões tem rótulos acessíveis.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import * as front from '@/permissions/catalog'
import * as api from '../../api-clinic/src/v2/acesso/permissions/permissions.catalog'

const ROOT = join(__dirname, '..', 'src')
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const full = join(dir, name)
  return statSync(full).isDirectory() ? walk(full) : /\.(vue|ts|js)$/.test(name) ? [full] : []
})
const files = walk(ROOT)
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

describe('catálogo', () => {
  it('front espelha exatamente o catálogo da API', () => {
    expect(front.PERMISSION_CATALOG).toEqual(api.PERMISSION_CATALOG)
    expect(front.ALL_PERMISSION_KEYS).toEqual(api.ALL_PERMISSION_KEYS)
    expect(front.PERMISSION_CATALOG_VERSION).toBe(api.PERMISSION_CATALOG_VERSION)
    expect(front.SCOPE_LABELS).toEqual(api.SCOPE_LABELS)
  })
})

describe('sem checagem solta de cargo', () => {
  // Permitido: rótulos (`roleLabels[user?.role]`), chave de cache e categoria profissional
  // em permissions/memberCategory.ts. Proibido: decidir acesso por cargo.
  const FORBIDDEN = [
    /user\??\.role\s*[!=]==/,
    /\.includes\(\s*(?:currentUser\.value|authStore\.user|auth\.user|user\.value|user)\??\.role\s*\)/,
    /\[\s*'owner'\s*,\s*'gerente'[^\]]*\]\.includes\(/,
  ]
  const ALLOWED_FILES = new Set(['permissions/memberCategory.ts'])
  it('nenhum arquivo decide acesso por `user.role`', () => {
    const offenders = files.flatMap((file) => {
      const rel = relative(ROOT, file).replace(/\\/g, '/')
      if (ALLOWED_FILES.has(rel)) return []
      const lines = readFileSync(file, 'utf8').split(/\r?\n/)
      return lines.flatMap((line, i) => (FORBIDDEN.some((re) => re.test(line)) ? [`${rel}:${i + 1}: ${line.trim()}`] : []))
    })
    expect(offenders).toEqual([])
  })
})

describe('telas-chave mantêm as guardas (caso de referência e ações sensíveis)', () => {
  const cases: Array<[string, RegExp[]]> = [
    ['components/pages/dashboard/AppointmentDetailsModal.vue', [/status === 'Confirmado'\) return !can\('atendimentos\.iniciar'\)/, /can\('atendimentos\.cancelar'\)/, /canDelete = computed\(\(\) => can\('atendimentos\.delete'\)\)/, /can\('atendimentos\.remarcar'\)/]],
    ['views/pages/atendimentos/AppointmentsView.vue', [/v-if="can\('atendimentos\.iniciar'\)" @click\.stop="goToAppointmentPage\(appt\)"/, /can\('atendimentos\.cancelar'\)/]],
    ['views/pages/atendimentos/InProgressAppointmentView.vue', [/liaStore\.isAvailable && can\('prontuarios\.refinar_ia'\)/, /permission: 'prontuarios\.view'/, /permission: 'prontuarios\.anexos'/]],
    ['views/pages/pacientes/PatientDetailView.vue', [/allowedPatientTabs\(allPatientTabs, permissionsStore\)/, /activeTab === 'history' && can\('prontuarios\.view'\)/, /v-if="can\('pacientes\.edit'\)"/]],
    ['views/pages/calendario.vue', [/if \(!can\('atendimentos\.create'\)\) return/, /v-if="can\('agenda\.bloqueios_manage'\)"/]],
    ['views/pages/configuracoes/SettingsView.vue', [/permission: 'equipe\.view'/, /permission: 'auditoria\.view'/]],
    ['components/layout/useSidebarSections.ts', [/buildSidebarSections\(/]],
    ['components/layout/TopBar.vue', [/permissionsStore\.can\('pacientes\.create'\)/]],
  ]
  for (const [file, patterns] of cases) {
    it(file, () => {
      const source = read(file)
      for (const re of patterns) expect(source, String(re)).toMatch(re)
    })
  }
})

describe('acessibilidade básica da tela de permissões', () => {
  it('toda chave liga/desliga e todo seletor de alcance têm rótulo', () => {
    const editor = read('components/pages/configuracoes/permissions/RoleEditorDrawer.vue')
    const switches = editor.match(/<Switch[\s\S]*?\/>/g) ?? []
    expect(switches.length).toBeGreaterThan(0)
    for (const s of switches) expect(s).toMatch(/:label=|label=/)
    const selects = editor.match(/<StyledSelect[\s\S]*?\/>/g) ?? []
    for (const s of selects) expect(s).toMatch(/label=/)
    expect(editor).toMatch(/aria-labelledby/)
    expect(editor).toMatch(/role="alert"/)
  })
  it('acessos do membro também têm rótulos e alertas anunciados', () => {
    const drawer = read('components/pages/configuracoes/permissions/MemberAccessDrawer.vue')
    for (const s of drawer.match(/<StyledSelect[\s\S]*?\/>/g) ?? []) expect(s).toMatch(/label=/)
    expect(drawer).toMatch(/aria-live="polite"/)
  })
})
