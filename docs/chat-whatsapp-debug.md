# Chat do WhatsApp: tela de depuração

> **Estado:** implementado. Mostra o que acontece por trás da sincronização do WhatsApp
> (eventos recebidos, contatos e mensagens). API, rastros, redação e segurança em
> [api-clinic/docs/chat/DEBUG.md](../../api-clinic/docs/chat/DEBUG.md).

## Acesso

- Rota `marketing/chat/depuracao` (`marketing-chat-debug`), view
  [`ChatDebugView`](../src/views/pages/marketing/pages/ChatDebugView.vue).
- Ferramenta interna: não há link no CRM. Abra `/marketing/chat/depuracao` com `chat.debug` e `CHAT_DEBUG_ENABLED=true` na API (desligada por padrão).
- Permissão `chat.debug`: só o dono. Sem ela a tela mostra um estado bloqueado explicando
  o motivo. A API revalida e pode desligar tudo com `CHAT_DEBUG_ENABLED=false`
  (a permissão deixa de vir no resumo).

## Abas (`?aba=geral|linha|contatos|mensagens`)

| Aba | Componente | O que mostra |
|---|---|---|
| Visão geral | `ChatDebugOverview` | Conexão do WhatsApp, fila de jobs, contagens, último evento por etapa e um diagnóstico em linguagem simples |
| Linha do tempo | `ChatDebugTimeline` | Rastros por etapa (webhook, processamento, job, tempo real, conexão), com filtro por etapa, só falhas e contato; abre o evento bruto **redigido** |
| Contatos | `ChatDebugContacts` | Contatos sincronizados, busca e filtros (sem nome salvo, sem foto, sem vínculo, bloqueados); "Ver rastros" abre a linha do tempo do contato |
| Mensagens | `ChatDebugMessages` | Metadados das mensagens (direção, tipo, status, mídia, automação). O texto só abre sob demanda e fica auditado |

As abas ficam em `KeepAlive`: trocar de aba não perde filtro nem posição.

## Ao vivo

O botão "Atualização ao vivo" liga um polling (`useDebugPolling`) que busca só o que é
novo (`after` = último id). Ele não sobrepõe chamadas e pausa com a aba do navegador
oculta, a aba da tela desativada ou o botão desligado.

## Privacidade

Nenhum conteúdo de mensagem entra nos rastros. O texto de uma mensagem é lido por pedido
(`GET /debug/messages/:id/text`), fica só em memória e gera a auditoria
`CHAT_DEBUG_CONTENT_VIEW`. Telefones aparecem mascarados; o evento bruto passa por redação
na API.

## Erros

Cada aba tem estado de erro visível com "Tentar de novo" e mantém o que já estava na tela.
Como é uma tela técnica para o dono, ela pode usar nomes de etapas e resultados
(`message_created`, `duplicate` etc.), sempre traduzidos por
[`chatDebugFormat.js`](../src/features/chat/debug/chatDebugFormat.js); status HTTP, tokens e
IDs internos continuam fora da tela.

## Arquivos

| Arquivo | Papel |
|---|---|
| [`src/api/chat.js`](../src/api/chat.js) | `getDebugOverview`, `getDebugTraces`, `getDebugEvent`, `getDebugContacts`, `getDebugMessages`, `getDebugMessageText` |
| [`src/features/chat/debug/chatDebugFormat.js`](../src/features/chat/debug/chatDebugFormat.js) | Rótulos, resultados, datas, `diagnose()`, filtros, `mergeNewest` |
| [`src/features/chat/debug/useDebugPolling.js`](../src/features/chat/debug/useDebugPolling.js) | Polling com pausa |
| `src/features/chat/debug/components/` | As quatro abas |

## Testes e preview

```powershell
npm run test:chat
```

[`tests/chat-debug.spec.js`](../tests/chat-debug.spec.js) cobre diagnóstico, rótulos, mesclagem
e a linha do tempo ao vivo. Preview sem login:
`npm run dev:chat-preview` → `http://127.0.0.1:5190/?papel=dono#/marketing/chat/depuracao`
(dados em `tests/chat-preview/api-debug.js`). `?erro-debug=1` simula falha da API; sem
`?papel=dono` a tela aparece bloqueada.
