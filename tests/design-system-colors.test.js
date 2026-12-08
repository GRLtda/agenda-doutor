// Guarda das cores (docs/Design System/cores.md#paleta-primitiva).
// 1) toda variável --ds-*/--branco/--azul-* usada existe; 2) nenhuma variável aponta para si mesma;
// 3) nenhuma tela escreve hex em <style> (só tokens). Única exceção: as 3 cores da marca em global.css.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
// Têm tokens próprios (Retrospectiva, Lia) ou são a definição da paleta.
const EXCLUDED = ['src/features/retrospective', 'src/components/lia', 'src/assets/css/tokens.css', 'src/assets/css/palette.css']

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}
const files = walk(join(root, 'src'))
  .map(file => ({ rel: relative(root, file).split(sep).join('/'), file }))
  .filter(({ rel }) => /\.(vue|css)$/.test(rel))
  .map(item => ({ ...item, text: readFileSync(item.file, 'utf8') }))

const styleText = ({ rel, text }) =>
  rel.endsWith('.css') ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')
// 3, 4, 6 e 8 dígitos (as de 4 e 8 trazem transparência)
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})/g
// Definições das cores da marca: o valor literal mora aqui, de onde todo o resto deriva.
const BRAND_DEFINITION = /^\s*--(?:branco|azul-principal|azul-escuro)\s*:/
const excluded = rel => EXCLUDED.some(e => rel === e || rel.startsWith(e + '/'))

function hexUses() {
  const found = []
  for (const item of files) {
    if (excluded(item.rel)) continue
    styleText(item).split(String.fromCharCode(10)).forEach(line => {
      if (BRAND_DEFINITION.test(line)) return
      const hits = line.match(HEX)
      if (hits) found.push(`${item.rel}: ${hits.join(', ')}`)
    })
  }
  return found
}

// Variáveis usadas e ainda não definidas (cai no valor herdado). Defina em global.css e remova daqui.
const KNOWN_UNDEFINED = []

test('toda variável de cor usada está definida', () => {
  const defined = new Set(files.flatMap(({ text }) => [...text.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1])))
  const missing = new Set()
  for (const item of files) {
    // com fallback (var(--x, valor)) a variável ausente é inofensiva; sem fallback, a cor some
    for (const m of styleText(item).matchAll(/var\(\s*(--(?:ds-|branco|azul-|preto|cinza-)[\w-]*)\s*\)/g)) {
      if (!defined.has(m[1]) && !KNOWN_UNDEFINED.includes(m[1])) missing.add(`${m[1]} (${item.rel})`)
    }
  }
  assert.deepEqual([...missing], [])
})

test('nenhuma variável aponta para si mesma (ciclo invalida a cor inteira)', () => {
  const refs = {}
  for (const item of files) {
    for (const m of item.text.matchAll(/(--[\w-]+)\s*:\s*([^;{}]*);/g)) {
      ;(refs[m[1]] ||= new Set())
      for (const r of m[2].matchAll(/var\(\s*(--[\w-]+)/g)) refs[m[1]].add(r[1])
    }
  }
  const cyclic = []
  for (const name of Object.keys(refs)) {
    const seen = new Set()
    const visit = (n, stack) => {
      if (stack.includes(n)) return cyclic.push(name)
      if (seen.has(n)) return
      seen.add(n)
      for (const r of refs[n] || []) visit(r, [...stack, n])
    }
    visit(name, [])
  }
  assert.deepEqual([...new Set(cyclic)], [])
})

test('as cores da marca em global.css continuam literais', () => {
  const css = files.find(f => f.rel === 'src/assets/css/global.css').text
  for (const name of ['--branco', '--azul-principal', '--azul-escuro']) {
    assert.match(css, new RegExp(name + ': *#[0-9a-fA-F]{6};'), `${name} deve ser um hex`)
  }
})

test('nenhuma tela escreve cor em hex dentro de <style>', () => {
  assert.deepEqual(hexUses(), [], 'Use os tokens de palette.css/tokens.css (ou nomeie a cor nova na paleta); veja docs/Design System/cores.md')
})
