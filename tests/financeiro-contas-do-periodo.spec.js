// Contas por trás da visão geral: período, comparação, barras do gráfico e régua.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import CashFlowChart from '@/components/financeiro/CashFlowChart.vue'
import { sharesOf } from '@/utils/financeOverview'
import { barName, barTick, flowBars, flowUnit, niceScale, smoothPath } from '@/utils/cashFlow'
import { centsParts, formatCents } from '@/utils/cents'
import { comparisonFor, monthPeriod, periodName, stepPeriod, yearPeriod } from '@/utils/financePeriod'

vi.mock('@vueuse/core', async original => ({ ...await original(), useElementSize: () => ({ width: ref(800), height: ref(330) }) }))
const now = new Date(2026, 11, 26, 15)
const day = (month, date, year = 2026) => new Date(year, month - 1, date)

describe('período', () => {
  it('dá nome aos meses cheios e às datas soltas', () => {
    expect(periodName(monthPeriod(now), now)).toBe('Dezembro')
    expect(periodName(monthPeriod(day(12, 1, 2025)), now)).toBe('Dezembro de 2025')
    expect(periodName(monthPeriod(now, 3), now)).toBe('Outubro a dezembro')
    expect(periodName(yearPeriod(now), now)).toBe('2026')
    expect(periodName([day(12, 10), day(12, 18)], now)).toBe('10 a 18 de dez')
  })
  it('anda pelo mesmo tamanho, sem perder o fim do mês', () => {
    expect(stepPeriod([day(2, 1), day(2, 28)], 1)).toEqual([day(3, 1), day(3, 31)])
    expect(stepPeriod(monthPeriod(now, 3), -1)).toEqual([day(7, 1), day(9, 30)])
    expect(stepPeriod([day(12, 10), day(12, 18)], 1)).toEqual([day(12, 19), day(12, 27)])
  })
  it('compara só com a parte equivalente do anterior', () => {
    expect(comparisonFor(monthPeriod(day(11, 5)), now)).toEqual({ period: [day(10, 1), day(10, 31)], label: 'em outubro' })
    expect(comparisonFor(monthPeriod(now, 3), now)).toEqual({ period: [day(7, 1), day(9, 26)], label: 'entre 1 de jul e 26 de set' })
    expect(comparisonFor(yearPeriod(now), now).label).toBe('em 2025 até 26 de dez')
    // Dia 31 contra um mês de 30: compara o mês inteiro.
    expect(comparisonFor(monthPeriod(now), new Date(2026, 11, 31)).period).toEqual([day(11, 1), day(11, 30)])
    expect(comparisonFor(monthPeriod(day(1, 1, 2027)), now)).toBe(null)
  })
})

describe('gráfico', () => {
  const daily = [{ date: '2026-12-02', inCents: 500, outCents: 0 }, { date: '2026-12-10', inCents: 100, outCents: 900 }]
  it('completa os dias sem movimento e não desenha saldo no futuro', () => {
    const bars = flowBars(daily, monthPeriod(now), now)
    expect(bars).toHaveLength(31)
    expect([bars[0], bars[1], bars[9], bars[25]].map(bar => bar.balanceCents)).toEqual([0, 500, -300, -300])
    expect(bars[26].balanceCents).toBe(null)
    expect(bars[25].isNow).toBe(true)
  })
  it('junta por semana e por mês sem perder nem repetir dinheiro', () => {
    for (const period of [monthPeriod(now, 3), yearPeriod(now)]) {
      const bars = flowBars(daily, period, now)
      expect(bars.reduce((sum, bar) => sum + bar.inCents - bar.outCents, 0)).toBe(-300)
    }
    expect([monthPeriod(now), monthPeriod(now, 3), yearPeriod(now)].map(flowUnit)).toEqual(['day', 'week', 'month'])
    const [first] = flowBars(daily, monthPeriod(now, 3), now)
    expect([barName(first, 'week'), barTick(first, 'week')]).toEqual(['1 a 4 de outubro', '1 out'])
  })
  it('a régua inclui o zero, em números redondos', () => {
    expect(niceScale(-955000, 410000).ticks).toEqual([-750000, -500000, -250000, 0, 250000])
    expect(niceScale(0, 1339541, 3).ticks).toEqual([0, 500000, 1000000])
    expect(niceScale(0, 0).ticks[0]).toBe(0)
  })
  it('a curva nunca passa dos valores medidos', () => {
    const ys = smoothPath([{ x: 0, y: 10 }, { x: 10, y: 50 }, { x: 20, y: 50 }, { x: 30, y: 12 }]).match(/,(-?[\d.]+)/g).map(value => Number(value.slice(1)))
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(10)
    expect(Math.max(...ys)).toBeLessThanOrEqual(50)
  })
})

it('mostra centavos só quando existem', () => {
  expect([formatCents(420000), formatCents(1250), formatCents(-500)].map(value => value.replace(/\s/g, ' '))).toEqual(['R$ 4.200', 'R$ 12,50', '-R$ 5'])
  expect(centsParts(-1339541)).toEqual({ sign: '−', number: '13.395', decimals: ',41' })
})

it('as porcentagens somam 100', () => {
  for (const values of [[1, 1, 1], [335, 335, 330], [1000, 1, 1], [7, 7, 7, 7, 7, 7]]) expect(sharesOf(values).reduce((sum, value) => sum + value, 0)).toBe(100)
  expect(sharesOf([0, 0])).toEqual([0, 0])
})

describe('dia só com estorno', () => {
  let wrapper
  afterEach(() => wrapper.unmount())
  const numbers = path => [...path.matchAll(/[,VQ ](-?[\d.]+)(?=[QHVZ ]|$)/g)].map(([, value]) => Number(value))
  it.each([['de recebimento', { inCents: -90000, outCents: 0 }, 'Estorno'], ['de pagamento', { inCents: 0, outCents: -90000 }, 'Estorno de pagamento']])('%s fica cinza, dentro do gráfico e com o nome certo', async (_, values, name) => {
    wrapper = mount(CashFlowChart, { props: { daily: [{ date: '2026-12-02', inCents: 10000, outCents: 10000 }, { date: '2026-12-06', ...values }], period: monthPeriod(now) } })
    await nextTick()
    const drawn = group => wrapper.findAll(`${group} path`).map(path => path.attributes('d')).filter(Boolean)
    expect([drawn('.ups').length, drawn('.downs').length, drawn('.backs').length]).toEqual([1, 1, 1])
    for (const value of numbers(drawn('.backs')[0])) { expect(value).toBeGreaterThan(0); expect(value).toBeLessThan(330) }
    await wrapper.find('.cash-flow').trigger('pointermove', { clientX: 52 + (738 / 31) * 5.5, pointerType: 'mouse' })
    const labels = wrapper.findAll('.card p').map(row => row.text())
    expect(labels.some(label => label.startsWith(`${name}`) && label.includes('90'))).toBe(true)
  })
})
