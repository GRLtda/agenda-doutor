<script setup lang="ts">
/**
 * Aviso de permissões que não funcionam do jeito que estão (ex.: preencher
 * anamnese sem ver anamnese). Ver docs/permissoes.md#permissões-que-dependem-de-outra.
 */
import { computed } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import { permissionName } from '@/permissions/dependencies'
import type { PermissionIssue } from '@/permissions/dependencies'

const props = defineProps<{ issues: PermissionIssue[]; fixLabel?: string }>()
const emit = defineEmits<{ (e: 'fix'): void }>()
const title = computed(() => (props.issues.length === 1 ? '1 permissão precisa de ajuste' : `${props.issues.length} permissões precisam de ajuste`))
</script>

<template>
  <section v-if="issues.length" class="issues" role="status" aria-label="Permissões que precisam de ajuste">
    <AlertTriangle :size="20" class="issues__icon" aria-hidden="true" />
    <div class="issues__text">
      <strong>{{ title }}</strong>
      <ul>
        <li v-for="issue in issues" :key="issue.key"><b>{{ permissionName(issue.key) }}:</b> {{ issue.message }}</li>
      </ul>
    </div>
    <AppButton v-if="fixLabel" size="sm" variant="default" @click="emit('fix')">{{ fixLabel }}</AppButton>
  </section>
</template>

<style scoped>
.issues { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border: 1px solid var(--ds-warning-border); border-radius: var(--ds-radius-md); background: var(--ds-warning-bg); color: var(--ds-warning-text); }
.issues__icon { flex-shrink: 0; }
.issues__text { flex: 1; min-width: min(100%, 240px); font-size: 0.875rem; }
.issues__text ul { margin: var(--ds-space-1) 0 0; padding: 0; list-style: none; max-height: 9.5rem; overflow-y: auto; }
.issues__text li + li { margin-top: var(--ds-space-1); }
</style>
