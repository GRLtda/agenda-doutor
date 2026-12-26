<script setup>
// Convites da equipe: os que esperam resposta e, no fim, os recusados. Documentação: docs/equipe.md
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useToast } from '@/lib/toast'
import { useEmployeesStore } from '@/stores/employees'
import { usePermissionsStore } from '@/stores/permissions'
import { formatDate } from '@/utils/format'

const props = defineProps({
  roleLabel: { type: Function, required: true }, // o mesmo nome de cargo da lista da equipe
  hasMenu: Boolean, // guarda o lugar dos três pontos, para alinhar com a equipe
})
const employees = useEmployeesStore()
const permissions = usePermissionsStore()
const toast = useToast()
const canInvite = computed(() => permissions.can('equipe.invite'))
const canRemove = computed(() => permissions.can('equipe.remove'))

const invites = computed(() => [...employees.pendingInvitations, ...(employees.declinedInvitations || [])].map(invite => {
  const isDeclined = invite.status === 'declined'
  const isExpired = !isDeclined && Boolean(invite.tokenExpires) && new Date(invite.tokenExpires).getTime() < Date.now()
  return {
    ...invite, isDeclined, isExpired,
    detail: `${props.roleLabel(invite.role)}, enviado em ${formatDate(invite.createdAt, '—')}`,
    state: isDeclined ? 'Recusado' : isExpired ? 'Expirado' : 'Aguardando aceite',
    until: isDeclined || !invite.tokenExpires ? '' : `${isExpired ? 'venceu' : 'vale até'} ${formatDate(invite.tokenExpires)}`,
  }
}))

const leaving = ref(null)
const isCancelling = ref(false)
async function cancelInvite() {
  const { _id, email } = leaving.value
  isCancelling.value = true
  const { success, error } = await employees.cancelPendingInvitation(_id)
  isCancelling.value = false
  leaving.value = null
  if (success) toast.success(`Convite para ${email} cancelado.`)
  else toast.error(error)
}
async function renew({ _id, email }) {
  const { success, token, error } = await employees.renewInvitation(_id)
  if (!success) return toast.error(error)
  toast.success(`Convite para ${email} reenviado por e-mail. O link novo vale por 7 dias.`)
  await copyLink(token)
}
async function copyLink(token) {
  if (!token) return
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/e/${token}`)
    toast.info('Link do convite copiado.')
  } catch {
    toast.error('O navegador não deixou copiar o link. Libere a área de transferência e tente de novo.')
  }
}
</script>

<template>
  <PatientPanel v-if="invites.length" title="Convites" flush>
    <ul class="invites" aria-label="Convites">
      <li v-for="invite in invites" :key="invite._id">
        <div class="who"><strong>{{ invite.email }}</strong><small>{{ invite.detail }}</small></div>
        <div class="state"><span :class="{ off: invite.isDeclined || invite.isExpired }">{{ invite.state }}</span><small v-if="invite.until">{{ invite.until }}</small></div>
        <span v-if="hasMenu" class="dots"><AppDropdownActions v-if="canInvite || (canRemove && !invite.isDeclined)" menu-width="210px">
          <template #default="{ close }">
            <button v-if="invite.token && !invite.isExpired && canInvite" type="button" class="dropdown-item" @click="close(); copyLink(invite.token)"><AnimatedIcon name="copy" :size="16" />Copiar link</button>
            <button v-if="canInvite" type="button" class="dropdown-item" @click="close(); renew(invite)"><AnimatedIcon name="refresh" :size="16" />{{ invite.isDeclined ? 'Convidar de novo' : 'Gerar novo link' }}</button>
            <button v-if="canRemove && !invite.isDeclined" type="button" class="dropdown-item delete" @click="close(); leaving = invite"><AnimatedIcon name="cancel" :size="16" />Cancelar convite</button>
          </template>
        </AppDropdownActions></span>
      </li>
    </ul>
  </PatientPanel>
  <AppConfirmDialog :model-value="Boolean(leaving)" :title="`Cancelar o convite de ${leaving?.email}?`" description="O link enviado deixa de funcionar. Depois dá para convidar de novo." confirm-label="Cancelar convite" cancel-label="Manter convite" :loading="isCancelling" @update:model-value="leaving = null" @confirm="cancelInvite" />
</template>

<style scoped>
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 64px; padding: 10px var(--ds-space-3) 10px var(--ds-space-4); font-size: var(--ds-font-base); }
li + li { border-top: 1px solid var(--ds-border); }
.who { flex: 1; min-width: 0; }
strong { display: block; overflow-wrap: anywhere; font-weight: 600; }
small { display: block; margin-top: 2px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.state { flex: none; text-align: right; }
.dots { flex: none; width: 36px; }
.off { color: var(--ds-red-600); }
@container (max-width: 520px) { li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 var(--ds-space-2); } .state { grid-row: 2; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 6px; margin-top: 4px; text-align: left; font-size: var(--ds-font-sm); } .state small { margin: 0; } li > :last-child:not(.state) { grid-row: 1 / 3; grid-column: 2; } }
</style>
