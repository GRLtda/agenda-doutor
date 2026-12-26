import test from 'node:test'
import assert from 'node:assert/strict'
import { serverFileName } from '../src/utils/saveFile.js'

test('nome do arquivo vem da API, com acento', () => {
  const name = 'Orçamento - Olheiras - Ana Prado.pdf'
  const headers = { 'content-disposition': `attachment; filename="Orcamento.pdf"; filename*=UTF-8''${encodeURIComponent(name)}` }
  assert.equal(serverFileName({ headers }), name)
  assert.equal(serverFileName({ headers: {} }), '')
  assert.equal(serverFileName({ headers: { 'content-disposition': "attachment; filename*=UTF-8''%E0%A4%A" } }), '')
})
