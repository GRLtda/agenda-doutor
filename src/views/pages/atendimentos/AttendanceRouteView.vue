<script setup>
// Rota do atendimento em andamento. A tela é desenhada pelo AttendanceHost
// (montado no DefaultLayout); esta rota só mantém a sessão em sincronia com a URL:
// entrar abre/restaura, sair minimiza (o atendimento continua vivo no widget).
// Documentação: docs/atendimento.md#minimizar-o-atendimento
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useAttendanceSessionStore } from '@/stores/attendanceSession'

const session = useAttendanceSessionStore()

onBeforeRouteUpdate((to, from) => {
  session.open(to.params, from)
})

onBeforeRouteLeave(() => {
  if (session.isOpen) session.minimize()
})
</script>

<template>
  <div class="attendance-route-placeholder" aria-hidden="true"></div>
</template>
