import { reactive } from 'vue'
import { downloadLiaReport } from '@/api/lia'
import { apiMessage } from '@/utils/apiError'
import { readBlobError } from '@/utils/blobError'
import { saveResponse } from '@/utils/saveFile'

// Por relatório, para que o download pedido por comando apareça no mesmo botão do cartão.
const downloads = reactive({})
const EXTENSIONS = { xlsx: 'xlsx', pdf: 'pdf' }

export function useLiaReportDownload() {
  async function download({ conversationId, reportId, format, title }) {
    if (!conversationId || !reportId || !EXTENSIONS[format] || downloads[reportId]?.format) return
    downloads[reportId] = { format, error: '' }
    try {
      const response = await downloadLiaReport(conversationId, reportId, format)
      saveResponse(response, `${title || 'Relatório'}.${EXTENSIONS[format]}`)
      delete downloads[reportId]
    } catch (failure) {
      downloads[reportId] = { format: null, error: apiMessage(await readBlobError(failure), 'Não foi possível baixar o relatório agora. Tente de novo em instantes.') }
    }
  }
  return { downloads, download }
}
