// Guarda do padrão de controles (docs/Design System/controles.md).
// Falha quando uma tela volta a (1) sobrescrever borda, raio, altura ou fundo dos controles
// compartilhados com :deep(), ou (2) escreve uma busca à mão em vez de usar AppSearchInput.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const src = join(root, 'src')

function vueFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? vueFiles(full) : full.endsWith('.vue') ? [full] : []
  })
}

const files = vueFiles(src).map(file => ({ file, rel: relative(root, file).split(sep).join('/'), text: readFileSync(file, 'utf8') }))

const SHARED_CLASSES = '(?:form-input|select-button|input-wrapper|period-trigger|styled-wrapper|currency-input)'
const LOOK = /(?:^|[;{\s])(?:border(?:-color|-width|-radius)?|border-(?:top|right|bottom|left)(?:-[a-z]+)?|box-shadow|height|min-height|max-height|background(?:-color)?)\s*:/i

// Sobrescritas que a tela já faz e são aceitas, com o motivo.
const ALLOWED_OVERRIDES = {
  // Telas de autenticação no celular: alvo de toque maior (52px) em todos os campos e botões.
  'src/views/pages/autenticacao/LoginView.vue': 'alvo de toque do celular',
  'src/views/pages/autenticacao/RegisterView.vue': 'alvo de toque do celular',
}

// Buscas escritas à mão que são aceitas, com o motivo.
const ALLOWED_SEARCH = {
  'src/components/global/AppSearchInput.vue': 'é o componente',
  'src/components/pages/patients/GalleryFolderPicker.vue': 'busca embutida em painel flutuante de pastas',
  'src/components/lia/LiaConversationSearch.vue': 'diálogo da Lia, com o visual próprio da Lia (--lia-*)',
}

function styleBlocks(text) {
  return [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(match => match[1])
}

test('nenhuma tela sobrescreve a aparência dos controles compartilhados com :deep()', () => {
  const offenders = []
  const rule = new RegExp(`([^{}]*:deep\\(\\.${SHARED_CLASSES}[^)]*\\)[^{}]*)\\{([^}]*)\\}`, 'g')
  for (const { rel, text } of files) {
    if (ALLOWED_OVERRIDES[rel]) continue
    for (const css of styleBlocks(text)) {
      for (const match of css.matchAll(rule)) {
        if (LOOK.test(match[2])) offenders.push(`${rel}: ${match[1].trim().split('\n').pop().trim()}`)
      }
    }
  }
  assert.deepEqual(offenders, [], 'Use o componente compartilhado e os tokens --ds-control-*; veja docs/Design System/controles.md')
})

test('toda busca usa AppSearchInput', () => {
  const offenders = files
    .filter(({ rel }) => !ALLOWED_SEARCH[rel])
    .filter(({ text }) => /<input[^>]*type="search"/.test(text))
    .map(({ rel }) => rel)
  assert.deepEqual(offenders, [], 'Use <AppSearchInput v-model="..."/>; veja docs/Design System/controles.md')
})

test('componentes de campo aplicam a classe .ds-control', () => {
  const required = {
    'src/components/global/FormInput.vue': 'form-input ds-control',
    'src/components/global/PasswordInput.vue': 'form-input ds-control',
    'src/components/global/CurrencyInput.vue': 'currency-input ds-control',
    'src/components/global/PhoneInputWithDDI.vue': 'styled-wrapper ds-control',
    'src/components/global/StyledSelect.vue': 'select-button ds-control',
    'src/components/global/StyledMultiSelect.vue': 'select-button ds-control',
    'src/components/global/SearchableSelect.vue': 'input-wrapper ds-control',
    'src/components/global/AppDateRangePicker.vue': 'period-trigger ds-control',
    'src/components/global/AppSearchInput.vue': 'app-search ds-control',
  }
  const missing = Object.entries(required)
    .filter(([rel, cls]) => !files.find(f => f.rel === rel)?.text.includes(cls))
    .map(([rel]) => rel)
  assert.deepEqual(missing, [])
})

test('AppButton usa o mesmo raio e as mesmas alturas dos campos', () => {
  const button = files.find(f => f.rel === 'src/components/global/AppButton.vue').text
  assert.match(button, /border-radius:\s*var\(--ds-radius-control\)/)
  for (const size of ['sm', 'md', 'lg']) assert.match(button, new RegExp(`height:\\s*var\\(--ds-control-height-${size}\\)`))
})

test('no toque, todo campo de digitação tem 16px (evita o zoom do iPhone)', () => {
  const css = readFileSync(new URL('../src/assets/css/controls.css', import.meta.url), 'utf8')
  assert.match(css, /@media \(max-width: 768px\) and \(pointer: coarse\) \{[^@]*textarea[^@]*font-size: 16px !important/)
})
