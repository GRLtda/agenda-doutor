// Faixa do topo no app instalado. Documentação: docs/barra-celular.md#topo
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('app instalado: topo branco com letra escura', () => {
  const doc = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
  const meta = name => doc.querySelector(`meta[name="${name}"]`)?.content
  // Com a etiqueta, o iPhone usa a cor do sistema (cinza no modo escuro) em vez da cor da página.
  expect(meta('apple-mobile-web-app-status-bar-style')).toBeUndefined()
  expect(doc.querySelector('style').textContent).toContain('html, body { background-color: #ffffff; color-scheme: light; }')
  expect(meta('theme-color')).toBe('#ffffff')
  const manifest = readFileSync('vite.config.ts', 'utf8')
  expect(manifest).toContain("theme_color: '#ffffff'")
  expect(manifest).toContain("background_color: '#ffffff'")
})

it('iPhone novo: a faixa pega a cor de um elemento fixo no topo', () => {
  const app = readFileSync('src/App.vue', 'utf8')
  expect(app).toContain('<div class="status-strip" aria-hidden="true" />')
  expect(app).toMatch(/\.status-strip \{ position: fixed; z-index: -1;[^}]*width: 100%; height: max\(12px[^}]*background-color: var\(--branco\)/)
})

it('ícones do app não têm transparência (o aparelho poria fundo preto)', () => {
  // Byte 25 do PNG é o tipo de cor; 2 é RGB, sem canal alfa.
  for (const file of ['apple-touch-icon.png', 'icon-512.png']) expect(readFileSync(`public/${file}`)[25]).toBe(2)
})
