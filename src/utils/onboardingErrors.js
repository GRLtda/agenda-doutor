// Contrato de erros do onboarding no app. Cada falha de cada etapa vira um
// aviso com título, motivo, próximo passo e ações, para a pessoa nunca ficar
// sem saber o que fazer. Os códigos vêm da API:
//   api-agendadoutor/docs/ONBOARDING_CONTRATO.md
// Documentação do app: docs/onboarding-contrato.md
import { parseApiError } from '@/utils/apiError'

// Ações que as telas sabem executar.
export const ACTIONS = ['retry', 'support', 'login', 'panel', 'skip_photo', 'update_card']

const NOTHING_CHARGED = 'Nada foi cobrado.'

const STEP_LABEL = {
  clinic: 'salvar a clínica',
  hours: 'salvar os horários',
  logo: 'enviar a foto',
  checkout: 'abrir o checkout',
  portal: 'abrir a troca de cartão',
}

// O que fica preservado em cada etapa quando algo falha (dito ao usuário).
const KEPT = {
  clinic: 'Seus dados continuam no formulário.',
  hours: 'Seus horários continuam aqui.',
  logo: 'A clínica continua salva.',
  checkout: `${NOTHING_CHARGED} Os dados da clínica continuam salvos.`,
  portal: `${NOTHING_CHARGED}`,
}

const notice = (kind, icon, title, message, actions = [], extra = {}) => ({ kind, icon, title, message, actions, wait: 0, fields: null, ...extra })

/**
 * @param {'clinic'|'hours'|'logo'|'checkout'|'portal'} step
 * @param {unknown} error erro do axios (ou objeto com `response`)
 * @returns {{ kind, icon, title, message, actions: string[], wait: number, fields: object|null, code: string }}
 */
export function describeOnboardingError(step, error) {
  const e = parseApiError(error)
  const label = STEP_LABEL[step] || 'concluir esta etapa'
  const kept = KEPT[step] || ''
  const extraActions = step === 'logo' ? ['skip_photo'] : []
  let result

  if (e.offline) {
    result = notice('warning', 'wifi', 'Sem conexão com a internet', `Não conseguimos ${label} porque a conexão caiu. ${kept} Confira a internet e tente de novo.`, ['retry', ...extraActions])
  } else if (e.status === 401) {
    result = notice('info', 'shield', 'Sua sessão terminou por segurança', `Entre novamente para continuar. ${kept}`, ['login'])
  } else if (e.code === 'TRIAL_ACTIVE') {
    result = notice('info', 'info', 'Seu teste gratuito ainda está ativo', e.message || 'Você pode usar o Agenda Doutor normalmente. Escolha um plano quando o teste estiver perto de acabar.', ['panel'])
  } else if (e.code === 'ALREADY_SUBSCRIBED') {
    // Voltou ao onboarding depois de pagar (outra aba, botão voltar): a API não abre outro checkout.
    result = notice('info', 'info', 'Sua assinatura já está ativa', e.message || 'Nada foi cobrado de novo. É só entrar no painel.', ['panel'])
  } else if (e.code === 'SUBSCRIPTION_PAST_DUE') {
    result = notice('warning', 'alert', 'Atualize o cartão da assinatura', e.message || 'O último pagamento não foi aprovado. Troque o cartão para regularizar; nada novo será cobrado.', ['update_card', 'support'])
  } else if (e.code === 'CLINIC_ALREADY_EXISTS') {
    result = notice('info', 'info', 'Sua clínica já está cadastrada', e.message || 'Encontramos uma clínica neste cadastro. Siga para os horários.', [])
  } else if (e.code === 'STORAGE_QUOTA_EXCEEDED') {
    result = notice('warning', 'alert', 'Sem espaço para a foto', e.message || 'O espaço de armazenamento da clínica está cheio. Continue sem foto e adicione depois.', ['skip_photo', 'support'])
  } else if (e.fields && Object.keys(e.fields).length) {
    // Erro de campo: a mensagem vai no próprio campo (regra do AGENTS.md).
    result = notice('error', 'alert', 'Confira os campos destacados', e.message || 'Alguns campos precisam de ajuste.', [], { fields: e.fields })
  } else if (e.action === 'fix_fields') {
    result = notice('error', 'alert', step === 'logo' ? 'Não foi possível usar essa foto' : 'Confira os dados informados', e.message || 'Ajuste as informações e tente de novo.', extraActions)
  } else if (e.status === 429 || e.action === 'wait') {
    result = notice('warning', 'clock', e.code === 'CHECKOUT_IN_PROGRESS' ? 'Já estamos abrindo o checkout' : 'Muitas tentativas seguidas', e.message || 'Aguarde cerca de um minuto e tente de novo.', ['retry'], { wait: e.retryAfterSeconds || (e.status === 429 ? 60 : 0) })
  } else if (e.action === 'support' || e.retryable === false) {
    result = notice('error', 'server', step === 'checkout' ? 'Este plano não pôde ser aberto agora' : `Não foi possível ${label}`, e.message || `${kept} Fale com o suporte para concluir.`, ['support', ...extraActions])
  } else if (e.status >= 500 || e.action === 'retry') {
    result = notice('error', 'server', `Não foi possível ${label}`, e.message || `Tivemos um problema do nosso lado. ${kept} Tente novamente em instantes ou fale com o suporte.`, ['retry', 'support', ...extraActions])
  } else {
    result = notice('error', 'alert', `Não foi possível ${label}`, e.message || `${kept} Tente novamente.`, ['retry', 'support', ...extraActions])
  }
  return { ...result, code: e.code || (e.offline ? 'OFFLINE' : '') }
}

export function openSupportChat(text = 'Olá! Preciso de ajuda para concluir meu cadastro.') {
  window.open(`https://wa.me/5511921923978?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
}
