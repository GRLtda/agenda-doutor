// API simulada da tela de convite. Parâmetros em docs/equipe.md#convite-para-quem-já-tem-conta
const q = new URLSearchParams(location.search)
const photo = q.get('foto') !== '0'
const current = q.get('clinica') !== '0'
const wait = () => new Promise((resolve) => setTimeout(resolve, 500))
export const previewInvitation = async () => {
  await wait()
  const blocked = q.has('bloqueado')
  return {
    clinicName: 'Clínica Aurora', roleName: 'Médico(a)', clinicLogoUrl: photo ? new URL('../../src/assets/clinic2.webp', import.meta.url).href : null,
    currentClinicName: current ? 'Clínica Bela Vista' : null, currentClinicLogoUrl: photo && current ? new URL('../../src/assets/clinic1.webp', import.meta.url).href : null,
    futureAppointments: current ? 3 : 0, expiresAt: '2026-12-30T15:00:00.000Z', canAccept: !blocked,
    reason: blocked ? 'Você é dono(a) de uma clínica, então não dá para entrar em outra com esta conta. Peça um convite para outro e-mail.' : null,
  }
}
export const acceptInvitation = async () => {
  await wait()
  if (q.has('erro')) throw { response: { status: 409, data: { error: { code: 'INVITATION_NOT_ALLOWED', message: 'Não há mais vagas de médico no plano da Clínica Aurora.' } } } }
}
export const declineInvitation = wait
