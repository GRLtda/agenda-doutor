# Funil (Marketing → Funil)

Quadro de quem chamou a clínica. Regras e rotas: `api-agendadoutor/docs/FUNIL.md`.

| Arquivo | Papel |
|---|---|
| `src/features/funnel/funnel.ts` | Tipos, textos, avisos do cartão e busca, sem Vue |
| `src/features/funnel/useFunnel.ts` | Carrega, atualiza e move com resposta imediata |
| `src/features/funnel/stages.ts` | Cor e ícone de cada etapa |
| `src/views/pages/marketing/pages/FunnelView.vue` | Topo, quadro e lista. **Mesmos blocos e medidas de `AppointmentsView.vue`**: mudou lá, mude aqui. Exceção: o visual novo de Atendimentos (25/12/2026) ainda não veio para o funil |
| `src/features/funnel/components/` | Cartão, detalhes, adicionar, não fecharam e bloco no chat |

- `funil.view` vê; `funil.edit` liga, move, cria e encerra. `financeiro.valores` mostra dinheiro.
- Atualiza com `funil:changed` (conexão do chat) e a cada 20 s com a aba visível.
- Arrastar só no computador; em qualquer aparelho dá para trocar a etapa no cartão.
- Horários em Brasília, com as funções de `chatFormat.js`.

O painel do cartão segue `AppointmentDetailsModal.vue`. Não criar outro desenho para o funil.

Prévia: `npm run dev:chat-preview` e `http://127.0.0.1:5190/#/marketing/funil` (`?funil=off` mostra desligado).
Testes: `npm run test:chat`.
