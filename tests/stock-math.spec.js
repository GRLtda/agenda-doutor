// Contas do estoque: src/utils/stock.js, docs/estoque.md
import { expect, it } from 'vitest'
import { amountLabel, attention, buildCatalog, coverage, daysLeft, discardLabel, kitCapacity, lotDeadline, lotStage, matchesText, moveReason } from '@/utils/stock'

const now = new Date(2026, 11, 26, 22, 30) // tarde da noite: em UTC já é outro dia
const product = (_id, extra) => ({ _id, nome: _id, unidadeMedida: 'UNIDADE', ativo: true, quantidadeMinima: 10, ...extra })
const lot = (_id, produtoId, saldoAtual, day, extra) => ({ _id, produtoId, saldoAtual, status: 'ATIVO', dataValidade: `${day}T00:00:00.000Z`, ...extra })

it('a validade é um dia do calendário e não muda com o fuso nem com a hora', () => {
  expect(daysLeft('2026-12-26T00:00:00.000Z', now)).toBe(0)
  expect(lotDeadline(lot('a', 'p', 1, '2026-12-26'), now)).toBe('Vence hoje')
  expect(lotDeadline(lot('a', 'p', 1, '2026-12-27'), now)).toBe('Vence amanhã')
  expect(lotDeadline(lot('a', 'p', 1, '2026-12-25'), now)).toBe('Venceu há 1 dia')
})

it('separa os lotes por prazo; acabado e descartado ficam fora', () => {
  const stage = (day, extra) => lotStage(lot('a', 'p', 1, day, extra), now)
  expect([stage('2026-12-25'), stage('2027-01-25'), stage('2027-01-26'), stage('2027-03-26'), stage('2027-03-27')]).toEqual(['expired', 'soon', 'quarter', 'quarter', 'later'])
  expect(stage('2027-06-01', { status: 'DESCARTADO' })).toBe('discarded')
  expect(stage('2027-06-01', { saldoAtual: 0 })).toBe('empty')
})

it('o que venceu não conta como saldo, e a situação segue o mínimo', () => {
  const { products, lots } = buildCatalog({
    produtos: [product('baixo'), product('em-dia'), product('acabou'), product('inativo', { ativo: false }), product('no-minimo')],
    lotes: [lot('l1', 'baixo', 4, '2027-06-01'), lot('l2', 'baixo', 30, '2026-12-01'), lot('l3', 'em-dia', 0.1, '2027-06-01'), lot('l4', { _id: 'em-dia' }, 10.2, '2027-07-01'), lot('l5', 'no-minimo', 10, '2027-07-01'), lot('l6', 'sumiu', 10, '2027-07-01')],
  }, now)
  const found = Object.fromEntries(products.map(item => [item._id, item]))
  expect(found.baixo).toMatchObject({ balance: 4, expired: 30, situation: 'low' })
  expect(found['em-dia']).toMatchObject({ balance: 10.3, situation: 'ok' })
  expect(found['no-minimo'].situation).toBe('ok')
  expect(found.acabou.situation).toBe('out')
  expect(found.inativo.situation).toBe('inactive')
  expect(lots.map(({ _id }) => _id)).toEqual(['l2', 'l1', 'l3', 'l4', 'l5'])
  const groups = Object.fromEntries(attention({ products, lots }, 30, now).map(({ key, items }) => [key, items.map(item => item.lot?._id || item.product._id)]))
  expect(groups).toEqual({ expired: ['l2'], out: ['acabou'], low: ['baixo'], soon: [] })
})

it('o tempo que dura vem do uso em pacientes; uso desfeito e baixa não contam', () => {
  const products = [{ ...product('p'), balance: 10 }, { ...product('parado'), balance: 10 }]
  const move = (tipo, quantidade, motivoSaida) => ({ produtoId: 'p', tipo, quantidade, motivoSaida })
  const moves = [move('SAIDA_USO', 35), move('ENTRADA', 5, 'COMPENSACAO'), move('ENTRADA', 100), move('SAIDA_ADMINISTRATIVA', 50, 'PERDA')]
  expect(coverage(products, moves, 30)).toEqual([{ product: products[0], perWeek: 7, days: 10 }])
})

it('produto que chegou no meio do período é medido desde a chegada', () => {
  const at = days => new Date(now - days * 86400000).toISOString()
  const moves = [{ produtoId: 'p', tipo: 'SAIDA_USO', quantidade: 10, createdAt: at(2) }, { produtoId: 'p', tipo: 'ENTRADA', quantidade: 30, createdAt: at(10) }]
  const days = lots => coverage([{ ...product('p'), balance: 20, lots }], moves, 30, now)[0].days
  expect(days([{ createdAt: at(10) }])).toBe(20) // 1 por dia
  expect(days([{ createdAt: at(10) }, { createdAt: at(90) }])).toBe(60) // já tinha antes: vale o mês todo
})

it('até 90 dias o prazo é em dias, igual aos grupos da tela', () => {
  expect(lotDeadline(lot('a', 'p', 1, '2027-03-26'), now)).toBe('Vence em 90 dias')
  expect(lotDeadline(lot('a', 'p', 1, '2027-03-27'), now)).toBe('Vence em 3 meses')
})

it('o descarte diz o que acontece com o lote', () => {
  expect(discardLabel({ stage: 'expired', saldoAtual: 4 }, 'UNIDADE')).toBe('4 unidades vencidas serão descartadas')
  expect(discardLabel({ stage: 'expired', saldoAtual: 2.5 }, 'ML')).toBe('2,5 mL vencidos serão descartados')
  expect(discardLabel({ stage: 'later', saldoAtual: 1 }, 'SERINGA')).toBe('1 seringa será descartada')
})

it('o kit dá para o tanto do produto que acaba primeiro', () => {
  const products = [{ ...product('a'), balance: 7 }, { ...product('b'), balance: 0.9 }]
  const kit = kitCapacity({ itens: [{ produtoId: 'a', quantidadePadrao: 2 }, { produtoId: 'b', quantidadePadrao: 0.3 }] }, products)
  expect(kit.times).toBe(3)
  expect(kit.first.product._id).toBe('a')
  expect(kitCapacity({ itens: [{ produtoId: 'a', quantidadePadrao: 1 }, { produtoId: 'sumiu', quantidadePadrao: 1 }] }, products).times).toBe(0)
  const twice = kitCapacity({ itens: [{ produtoId: 'a', quantidadePadrao: 2 }, { produtoId: 'a', quantidadePadrao: 1 }] }, products)
  expect(twice.times).toBe(2) // 3 por uso, somando as duas linhas
  expect(kitCapacity({}, products)).toMatchObject({ times: 0, first: null })
})

it('textos: quantidade, motivo e busca sem acento', () => {
  expect([amountLabel(1, 'SERINGA'), amountLabel(0, 'UNIDADE'), amountLabel(2.5, 'ML')]).toEqual(['1 seringa', '0 unidades', '2,5 mL'])
  expect(moveReason({ tipo: 'ENTRADA', motivoSaida: 'COMPENSACAO' })).toBe('Voltou para o estoque')
  expect(matchesText(['Ácido hialurônico', null], 'hialuronico acido')).toBe(true)
  expect(matchesText(['Ácido hialurônico'], 'toxina')).toBe(false)
})
