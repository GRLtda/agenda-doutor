// Faixa do topo no app instalado. Documentação: docs/barra-celular.md#topo
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('app instalado: topo branco com letra escura', () => {
  const doc = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
  const meta = name => doc.querySelector(`meta[name="${name}"]`)?.content
  expect(meta('apple-mobile-web-app-status-bar-style')).toBe('default')
  expect(meta('theme-color')).toBe('#ffffff')
  const manifest = readFileSync('vite.config.ts', 'utf8')
  expect(manifest).toContain("theme_color: '#ffffff'")
  expect(manifest).toContain("background_color: '#ffffff'")
})
