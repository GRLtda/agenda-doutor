// Mesma regra de api-clinic/src/utils/password-policy.js; tests/signup-password-policy.spec.js confere que as duas concordam.
const MIN_LENGTH = 8
const MAX_LENGTH = 128

const COMMON = new Set(`password passw0rd password1 password123 senha123 senha1234 senha12345 minhasenha mudar123 trocar123
  qwertyui qwerty123 qwertyuiop asdfghjkl 1q2w3e4r 1q2w3e4r5t 1qaz2wsx zaq12wsx abc12345 abcd1234 a1b2c3d4 admin123 admin1234
  administrador iloveyou sunshine princess football baseball superman welcome1 welcome123 letmein1 trustno1 brasil123 brasil2025
  brasil2026 brasil2027 flamengo corinthians palmeiras saopaulo vascodagama gremio123 cruzeiro felicidade familia123 deusefiel
  jesuscristo jesus123 clinica123 clinica2025 clinica2026 clinica2027 doutor123 agendadoutor agenda123 medico123 consultorio`.split(/\s+/))

const SEQUENCES = ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm']

/** Motivo para recusar a senha, pronto para a tela; null quando ela serve. */
export function passwordProblem(password, { email } = {}) {
  if (typeof password !== 'string' || !password) return 'Informe uma senha.'
  if (password.length < MIN_LENGTH) return `A senha precisa ter pelo menos ${MIN_LENGTH} caracteres.`
  if (password.length > MAX_LENGTH) return `Use no máximo ${MAX_LENGTH} caracteres.`
  const plain = password.toLowerCase()
  const core = plain.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
  if (/^(.)\1+$/.test(plain) || COMMON.has(plain) || COMMON.has(core) || SEQUENCES.some((run) => core.length >= 4 && run.includes(core))) {
    return 'Esta senha é muito comum e fácil de adivinhar. Escolha outra.'
  }
  const address = String(email || '').trim().toLowerCase()
  if (address && (plain === address || core === address.split('@')[0])) return 'A senha não pode ser igual ao seu e-mail. Escolha outra.'
  return null
}
