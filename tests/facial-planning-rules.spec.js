import { expect, it } from 'vitest'
import { clickToMap, faceVariantFromGender, inferRegion, planningProcedures, planningProfessional, projectPoint } from '@/components/pages/pacientes/facialPlanning.js'

const rect = { left: 10, top: 20, width: 200, height: 400 }

it('clique e desenho do ponto são o inverso um do outro, com zoom e arraste', () => {
  const pan = { x: 14, y: -22 }
  const { x, y } = clickToMap({ clientX: 95, clientY: 190 }, rect, 150, pan)
  const shown = projectPoint({ x, y }, 150)
  expect(rect.left + (shown.x / 100) * rect.width + pan.x).toBeCloseTo(95)
  expect(rect.top + (shown.y / 100) * rect.height + pan.y).toBeCloseTo(190)
})

it('clique fora do rosto fica no limite do mapa', () => {
  expect(clickToMap({ clientX: -500, clientY: 9000 }, rect, 100, { x: 0, y: 0 })).toEqual({ x: 0, y: 100 })
})

it('nomeia as regiões e escolhe o rosto pelo cadastro', () => {
  expect([[50, 10], [30, 30], [70, 30], [50, 45], [30, 50], [70, 50], [50, 60], [20, 70], [50, 90]].map(([x, y]) => inferRegion(x, y))).toEqual([
    'Frontal', 'Região periocular esquerda', 'Região periocular direita', 'Nariz', 'Malar esquerda', 'Malar direita', 'Lábios', 'Mandíbula', 'Pescoço'])
  expect(['Masculino', 'M', 'male', 'Feminino', '', undefined].map(faceVariantFromGender)).toEqual(['MALE', 'MALE', 'MALE', 'FEMALE', 'FEMALE', 'FEMALE'])
})

it('resume o planejamento sem inventar nome', () => {
  expect(planningProcedures({ points: [{ procedureLabel: 'Toxina' }, { procedureLabel: 'Toxina' }, {}] })).toBe('Toxina')
  expect(planningProcedures({})).toBe('Sem pontos registrados')
  expect(planningProfessional({ points: [{ professionalName: 'Ana' }] })).toBe('Ana')
  expect(planningProfessional({})).toBe('Profissional não informado')
})
