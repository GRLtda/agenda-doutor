import { reactive } from 'vue'
import { downloadLiaReport } from '@/api/lia'
import { apiMessage } from '@/utils/apiError'
import { readBlobError } from '@/utils/blobError'

// Por relatório, para que o download pedido por comando apareça no mesmo botão do cartão.
const downloads = reactive({})
const EXTENSIONS = { xlsx: 'xlsx', pdf: 'pdf' }
const fileName = title => String(title || 'Relatório').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'relatorio'

export function useLiaReportDownload() {
  async function download({ conversationId, reportId, format, title }) {
    if (!conversationId || !reportId || !EXTENSIONS[format] || downloads[reportId]?.format) return
    downloads[reportId] = { format, error: '' }
    try {
      const { data } = await downloadLiaReport(conversationId, reportId, format)
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `${fileName(title)}.${EXTENSIONS[format]}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      delete downloads[reportId]
    } catch (failure) {
      downloads[reportId] = { format: null, error: apiMessage(await readBlobError(failure), 'Não foi possível baixar o relatório agora. Tente de novo em instantes.') }
    }
  }
  return { downloads, download }
}
