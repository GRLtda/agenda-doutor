# Histórico de envios

Marketing → Histórico (`LogsTab.vue`): as mensagens por dia, com a situação de cada uma. Ao abrir,
mostra até onde ela chegou, o texto enviado e, se não saiu, o motivo e o que fazer.

- As situações do topo e o que cada uma junta da API: `LOG_GROUPS` em
  `src/features/marketing/messageLog.ts`. Situação nova da API cai em **Na fila**.
- Motivo da falha: `logProblem`, no mesmo arquivo, traduz os textos da API. Motivo desconhecido
  mostra uma frase simples e o texto original em "Para o suporte".
- "Resultado incerto" aparece como **Incerta**: a mensagem pode ter chegado. Com as canceladas, fica em
  **Outras**, fora de "Falharam". A API guarda a incerta como `ERROR_WHATSAPP`, então a tela lê esses
  erros para separar; acima de mil, mostra um traço em vez do número.
- `metadata.recipientRole = professional`: o aviso foi para o profissional, não para o paciente.
- O código do país só aparece quando a API guardou qual é (`metadata.countryCode` ou número completo).
- `useMessageLogs.ts` busca a lista e as contagens. `GET /v2/crm/logs` filtra uma situação por vez,
  então os grupos com várias situações juntam as respostas na ordem do tempo.
- A API não filtra por data nem por tipo de mensagem; por isso a tela não oferece esses filtros.
- A busca acha o paciente (`pacientes.view`) e mostra só as mensagens dele. Não há reenvio aqui.

Testes: `tests/crm-message-logs.spec.js` (`npm run test:whatsapp`).
