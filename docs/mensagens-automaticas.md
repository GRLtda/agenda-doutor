# Mensagens automáticas

Marketing → Mensagens Automáticas (`MessagesTab.vue`): o caminho do paciente em ordem, uma chave
por mensagem e, ao lado, a conversa como ele vê no WhatsApp. No celular a conversa abre no toque.

- Etapa, ordem e quando cada mensagem sai: `src/features/marketing/automaticMessages.ts`.
  O texto precisa bater com a API, que é quem envia.
- A chave salva na hora. Se falhar, volta para a posição anterior. Sem texto, ligar abre a
  escolha (`MessageTextPicker.vue`); escolher o primeiro texto já liga, trocar depois não mexe na chave.
- Os nomes das mensagens ficam em `messageName` (`src/stores/crmSettings.js`) e valem também em
  Modelos e no Histórico. Os dados de exemplo da conversa ficam em `messagePreview.ts`.
- Com o WhatsApp desconectado aparece um aviso no topo, só para quem tem `marketing.conexao`.
- Sem `marketing.edit` a tela só mostra.
- Reagendamento também avisa o profissional, no celular do cadastro dele, com texto fixo da API.

Testes: `tests/crm-automatic-messages.spec.js` (`npm run test:whatsapp`).
