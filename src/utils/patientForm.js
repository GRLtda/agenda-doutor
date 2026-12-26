// Regras do cadastro de paciente: máscara de data, idade e o que falta para salvar.
export const onlyDigits = value => String(value || '').replace(/\D/g, '')

export const GENDERS = ['Feminino', 'Masculino', 'Outro'].map(value => ({ value, label: value }))
export const SOURCES = [['Instagram'], ['Indicação de amigo', 'Indicação'], ['Google'], ['Facebook'], ['Outros']].map(([value, label = value]) => ({ value, label }))

export function isValidCpf(value) {
  const cpf = onlyDigits(value)
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false
  const digit = size => {
    let sum = 0
    for (let i = 0; i < size; i += 1) sum += Number(cpf[i]) * (size + 1 - i)
    return ((sum * 10) % 11) % 10
  }
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10])
}

export function isValidPhone(value, countryCode) {
  const size = onlyDigits(value).length
  return onlyDigits(countryCode) === '55' ? size === 10 || size === 11 : size >= 6
}

/** 12031990 → 12/03/1990 enquanto digita. */
export const maskDate = value => onlyDigits(value).slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2')

/** 12/03/1990 → 1990-03-12. Data que não existe, futura ou de mais de 130 anos devolve ''. */
export function toIsoDate(text, now = new Date()) {
  const [, day, month, year] = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text || '') || []
  if (!year) return ''
  const date = new Date(+year, +month - 1, +day)
  if (date.getMonth() !== +month - 1 || date.getDate() !== +day || date > now || now.getFullYear() - +year > 130) return ''
  return `${year}-${month}-${day}`
}

export function ageOf(iso, now = new Date()) {
  if (!iso) return null
  const [year, month, day] = iso.split('-').map(Number)
  return now.getFullYear() - year - (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day) ? 1 : 0)
}

export const emptyPatient = () => ({
  name: '', nickname: '', birthText: '', cpf: '', phone: '', countryCode: '55', gender: '', referralSource: '', email: '',
  address: { cep: '', street: '', number: '', district: '', city: '', state: '', complement: '' },
})

/** Mensagem por campo. Vazio quando está tudo certo. */
export function patientErrors(data) {
  const errors = {}
  if (!data.name.trim()) errors.name = 'Escreva o nome do paciente.'
  if (!onlyDigits(data.phone)) errors.phone = 'Informe o telefone.'
  else if (!onlyDigits(data.countryCode)) errors.phone = 'Informe o código do país.'
  else if (!isValidPhone(data.phone, data.countryCode)) errors.phone = 'Confira o telefone: faltam números.'
  if (!data.gender) errors.gender = 'Escolha uma opção.'
  if (data.birthText && !toIsoDate(data.birthText)) errors.birthDate = 'Confira a data: dia, mês e ano.'
  if (data.cpf && !isValidCpf(data.cpf)) errors.cpf = 'Confira o CPF.'
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) errors.email = 'Confira o e-mail.'
  return errors
}

export function patientPayload({ birthText, ...data }) {
  return { ...data, name: data.name.trim(), email: data.email.trim(), birthDate: toIsoDate(birthText), cpf: onlyDigits(data.cpf), phone: onlyDigits(data.phone), countryCode: onlyDigits(data.countryCode), address: { ...data.address } }
}

/** 1990-03-12 (com ou sem hora) → 12/03/1990 */
export const textDate = iso => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

/** Paciente salvo → campos do formulário. */
export function patientFormFrom(patient) {
  const form = emptyPatient()
  for (const key of Object.keys(form)) if (key !== 'address' && patient[key]) form[key] = String(patient[key])
  for (const key of Object.keys(form.address)) form.address[key] = patient.address?.[key] || ''
  form.birthText = textDate(patient.birthDate)
  if (onlyDigits(form.countryCode) === '55') form.phone = onlyDigits(form.phone).replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
  form.cpf = onlyDigits(form.cpf).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  return form
}

/** Endereço em até três linhas curtas; vazio quando não tem nada. */
export const addressLines = ({ street, number, complement, district, city, state, cep } = {}) => [
  [[street, number].filter(Boolean).join(', '), complement].filter(Boolean).join(' · '),
  [district, [city, state].filter(Boolean).join('/')].filter(Boolean).join(' · '),
  cep && `CEP ${onlyDigits(cep).replace(/^(\d{5})(\d{3})$/, '$1-$2')}`,
].filter(Boolean)
