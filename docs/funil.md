# Funil (Marketing → Funil)

Quadro de quem chamou a clínica. Regras e rotas: `api-agendadoutor/docs/FUNIL.md`.

| Arquivo | Papel |
|---|---|
| `src/features/funnel/funnel.ts` | Tipos, textos, avisos, destaque do cartão (`cardLead`), filtros e busca, sem Vue |
| `src/features/funnel/useFunnel.ts` | Carrega, atualiza e move com resposta imediata |
| `src/features/funnel/stages.ts` | Cor e ícone de cada etapa |
| `src/views/pages/marketing/pages/FunnelView.vue` | Topo, quadro, lista e estados da tela |
| `BoardColumn`, `BoardCard`, `BoardViewSwitch` (`src/components/global/`) e `useBoardDrag`, `useCardFlight` | Peças do quadro, **as mesmas de Atendimentos**: mudou uma, muda nas duas telas. Contrato em [Atendimento](atendimento.md#quadro-de-atendimentos) |
| `src/features/funnel/components/` | Cartão, lista, filtro, detalhes, adicionar, não fecharam e bloco no chat |

- `funil.view` vê; `funil.edit` liga, move, cria e encerra. `financeiro.valores` mostra dinheiro.
- Atualiza com `funil:changed` (conexão do chat) e a cada 20 s com a aba visível.
- **Cartão:** em destaque, na cor da etapa, há quanto tempo a pessoa espera (ou o horário marcado, ou há quanto tempo está na etapa). Vermelho só no que é urgente: uma hora ou mais sem resposta, falta e orçamento recusado; âmbar no que pede atenção: menos de uma hora sem resposta, parado e horário que passou. Embaixo, nome, interesse (sem interesse, o celular), valor e uma ação só: Responder, Remarcar, Conversar ou Ver detalhes.
- **Lista:** separada por etapa, com a quantidade e a soma dos valores de cada uma. Vale também no celular. A escolha entre quadro e lista fica guardada no aparelho.
- **Filtrar:** Sem resposta, Remarcar e Parados, com a quantidade de cada um. O filtro em uso aparece no botão. Busca por nome, celular ou interesse.
- **Coluna vazia:** com o funil ainda sem ninguém, cada coluna explica quem aparece nela.
- Arrastar só no computador, e o cartão voa até a coluna; se a API recusar, ele volta; em qualquer aparelho dá para trocar a etapa no cartão.
- Horários em Brasília, com as funções de `chatFormat.js`.

As janelas (cartão, adicionar, não fecharam) usam as peças de [Sidebar com etapas](sidebar-etapas.md) e a busca de paciente do chat
(`ChatPatientPicker`). Não criar outro desenho para o funil.

Prévia: `npm run dev:chat-preview` e `http://127.0.0.1:5190/#/marketing/funil` (antes do `#`: `?funil=off` mostra desligado, `erro` e `vazio` mostram esses estados). No sistema inteiro: `npm run dev:system-preview`.
Testes: `npm run test:chat`.
