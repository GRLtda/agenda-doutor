// A regra de senha da tela é a mesma da API: o que uma aceita, a outra aceita.
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { passwordProblem } from '@/utils/passwordPolicy'

const api = createRequire(import.meta.url)('../../api-clinic/src/utils/password-policy.js')
const email = 'ana.lima@clinica.com'

it.each(['', '1234567', '123456', '12345678', 'aaaaaaaa', 'senha123', 'Senha123!', '!!qwertyui', 'clinica2026', email, 'ana.lima@', 'girassol azul', 'segura123', 'x'.repeat(129), undefined])(
  'mesma resposta da API para %j', (password) => {
    expect(passwordProblem(password, { email })).toBe(api.passwordProblem(password, { email }))
  })
