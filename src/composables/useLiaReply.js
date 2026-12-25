import { safeProductNavigation } from '@/components/lia/liaNavigation'
import { useLiaReportDownload } from './useLiaReportDownload'

/** O que uma resposta recém-chegada manda fazer. Nunca usar com mensagens do histórico: a tela abriria de novo. */
export function useLiaReply() {
  const { download } = useLiaReportDownload()
  function automaticTarget(message) {
    const wanted = message?.metadata?.autoNavigate
    if (!wanted?.id) return null
    const target = safeProductNavigation(message.metadata.navigation).find(item => item.id === wanted.id)
    return target ? { target, guide: wanted.mode === 'guide' } : null
  }
  function automaticDownload(message, conversationId) {
    const files = message?.metadata?.exports
    // Mais de um arquivo: o usuário escolhe nos botões.
    if (Array.isArray(files) && files.length === 1) void download({ conversationId, ...files[0] })
  }
  return { automaticTarget, automaticDownload }
}
