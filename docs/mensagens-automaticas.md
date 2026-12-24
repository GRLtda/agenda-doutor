# Mensagens automáticas

Marketing → Mensagens Automáticas (`MessagesTab.vue`). Segue o desenho da lista de Workflows
(`WorkflowsListView.vue`): mudou lá, mude aqui.

- Ordem, ícone e quando cada mensagem sai: `src/features/marketing/automaticMessages.ts`.
  O texto precisa bater com a API, que é quem envia.
- A chave salva na hora. Se falhar, volta para a posição anterior. Sem modelo, ligar abre o painel.
- Clicar na linha abre `AutomaticMessageDrawer.vue`: ligar, trocar o modelo e ver a prévia.
- Sem `marketing.edit` a tela só mostra.
- Reagendamento também avisa o profissional, no celular do cadastro dele, com texto fixo da API.

Testes: `tests/crm-automatic-messages.spec.js` (`npm run test:whatsapp`).
