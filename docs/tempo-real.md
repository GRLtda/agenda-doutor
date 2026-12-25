# Tempo real

O sistema fica ligado à API por uma conexão (Socket.io) e recebe avisos quando algo muda. Lado da API:
`api-clinic/docs/REALTIME.md`. O que ainda falta: [plano](plano-tempo-real.md).

**Regra principal:** o aviso só diz que mudou. A tela busca de novo pela rota normal, que filtra o que cada pessoa pode ver.
Gravar continua pela API. Sem conexão, o sistema funciona como antes.

## Código

| Arquivo | Papel |
| --- | --- |
| [realtime.js](../src/services/realtime.js) | A conexão, uma por aba: `onRealtime`, `startRealtime`, `stopRealtime`, `emitRealtime` |
| [useRealtimeSession.js](../src/composables/useRealtimeSession.js) | Liga ao entrar e desliga ao sair ou trocar de conta. Só no `DefaultLayout` |
| [useAgendaLive.js](../src/composables/useAgendaLive.js) | Mantém uma tela da agenda atualizada |
| [chatRealtime.js](../src/features/chat/chatRealtime.js) | Eventos do Chat e do Funil, na mesma conexão |

## Conexão

- Começa com o navegador ocioso, para não atrasar a primeira tela. O Socket.io só é baixado nessa hora.
- Queda de internet ou API reiniciando: volta sozinha, com espera sorteada para os aparelhos não voltarem juntos.
- Login vencido: renova e volta. Recusada depois de renovar: tenta cada vez mais devagar, até 5 minutos.
- Acesso alterado: a API derruba a conexão e ela volta já com o acesso novo.
- O Chat não desliga a conexão; ele só para de escutar.

## Agenda

Atendimentos, Calendário e Resumo usam `useAgendaLive(refresh, { busy })`:

- Avisos seguidos viram uma busca, com espera sorteada de até 0,8 s.
- `busy`: no meio de um arraste ou de uma gravação, espera terminar.
- Tela escondida não busca. Ao voltar, busca se algo mudou ou se ficou mais de 30 s fora. Ao reconectar, também.
- A busca usa `peek…` das lojas: não mostra carregamento, não apaga a tela se falhar e descarta a resposta se a pessoa gravou
  ou trocou de período no meio. Só `show…` troca o que está na tela.
- Em Atendimentos o cartão voa quando até 3 mudam de situação. Mais que isso, troca direto.
- Janelas já abertas (detalhes, formulário) não são alteradas, para não perder o que foi digitado.

## Tela nova

Escute com `onRealtime('modulo:evento', fn)` e pare ao sair da tela. Nunca grave dados vindos do aviso.

## Testes

`npm run test:calendar` (`agenda-live` e `realtime-connection`), `npm run test:chat` e `npm run test:attendance`.
