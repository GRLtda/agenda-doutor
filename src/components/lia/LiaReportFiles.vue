<script setup>
import { computed } from 'vue'
import { FileSpreadsheet, FileText } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import { useLiaReportDownload } from '@/composables/useLiaReportDownload'

const props = defineProps({ reportId: { type: String, required: true }, conversationId: { type: String, default: null }, title: { type: String, default: '' }, showTitle: Boolean })
const { downloads, download } = useLiaReportDownload()
const state = computed(() => downloads[props.reportId])
const save = format => download({ conversationId: props.conversationId, reportId: props.reportId, format, title: props.title })
</script>

<template>
  <div class="report-files">
    <strong v-if="showTitle">{{ title }}</strong>
    <div role="group" :aria-label="`Baixar ${title}`">
      <AppButton variant="outline" size="sm" :loading="state?.format === 'xlsx'" :disabled="!!state?.format" @click="save('xlsx')"><FileSpreadsheet :size="14" /> Planilha</AppButton>
      <AppButton variant="outline" size="sm" :loading="state?.format === 'pdf'" :disabled="!!state?.format" @click="save('pdf')"><FileText :size="14" /> PDF</AppButton>
    </div>
    <p v-if="state?.error" role="alert">{{ state.error }}</p>
  </div>
</template>

<style scoped>
.report-files { margin-top: 14px; }
.report-files>div { display: flex; flex-wrap: wrap; gap: 8px; }
.report-files strong { display: block; margin-bottom: 8px; font-size: .8125rem; font-weight: 500; }
.report-files p { margin: 8px 0 0; color: var(--destructive); font-size: .8125rem; line-height: 1.5; }
.report-files .app-button { font-family: inherit; }
.report-files .app-button :deep(.button-content) { display: inline-flex; align-items: center; gap: 6px; }
@media (max-width: 640px) { .report-files .app-button { min-height: 44px; } }
</style>
