# Financeiro

- [Visão geral](#visão-geral)
- [Contas a receber e a pagar](#contas-a-receber-e-a-pagar)
- [Caixa](#caixa)
- [Filtro por profissional](#filtro-por-profissional)
- [Verificação](#verificação)

## Visão geral

`FinanceiroResumoView.vue` (`/financeiro`) responde "como está o dinheiro da clínica?", nesta ordem: saldo e comparação, gráfico,
o que resolver, de onde veio e para onde foi, procedimentos e pacientes. Os dados vêm de `composables/useFinanceOverview.js`.

| Parte | De onde vem | Regra |
| --- | --- | --- |
| Saldo, Entrou, Saiu | `cash` de `/v2/financeiro/resumo` | Dinheiro que entrou e saiu nos dias do período. Entrou e Saiu já descontam estornos, para a conta fechar com o saldo |
| Ainda vai entrar, a pagar | `totals.openCents` de `/v2/financeiro/contas`, por vencimento | O que falta das contas que **vencem** no período. O `resumo` separa pelo dia do atendimento, por isso não serve aqui |
| Comparação | segunda chamada de `resumo` | Período em andamento se compara com a mesma parte do anterior (dezembro até o dia 26 contra novembro até o dia 26). Sem movimento antes, a frase não aparece |
| Gráfico | `cash.daily` | Dia em que o estorno passa do que entrou (ou saiu) tem barra cinza para o lado contrário, com "Estorno" no balão. Por dia até 45 dias, por semana até 190, por mês daí em diante. Se a API não mandar `daily`, o gráfico não aparece |
| Para resolver | `/v2/financeiro/contas`, uma chamada por tipo, só os totais | Não depende do período. Cada linha abre a lista com o mesmo filtro. As pagas em parte entram no valor e na lista |
| De onde veio, Para onde foi | `revenueByCategory`, `expenseByCategory` | Contas do período, pagas ou não. Cinco categorias; o resto vira "Outras" |
| Como pagaram | `cash.byMethod` | Só o que entrou |
| Procedimentos | `lucratividade/procedimentos` e `analise` | Uma linha por nome; a quantidade é a da análise, porque a lucratividade repete a quantidade em cada parcela. Custo e sobra só com `financeiro.valores`, também no relatório; sem custo registrado, a linha diz "sem custo" |
| Quem mais trouxe | `analise` | Leva à ficha de quem pode ver pacientes |

- A primeira chamada de `resumo` cria as contas que se repetem. As outras que também criam esperam por ela.
- Trocar o período rápido não mistura números: resposta de um período que já saiu da tela é descartada.
  Gráfico, título e Ver caixa usam o período dos dados que estão na tela.
- Período e profissional ficam no endereço (`startDate`, `endDate`, `professionalId`).
- O gráfico (`CashFlowChart.vue`) é SVG próprio, com uma régua para o saldo e outra para as barras: numa régua só, o saldo de vários
  meses deixaria as barras minúsculas. Mouse, toque e setas do teclado mostram o dia; clique ou Enter abre o caixa daquele dia.
- **Relatório** (`FinanceReport.vue`): folha para imprimir ou salvar em PDF pelo navegador, com clínica, período, saldo, categorias,
  procedimentos e todas as contas em aberto que vencem no período (vencidas, abertas e pagas em parte).

Peças para as outras telas do Financeiro, em `components/financeiro`: `MoneyValue` (valor grande com centavos menores), `MoneyBars`
(barras deitadas), `FinancePeriod` (setas, atalhos, calendário e profissional). Contas em `utils/cents.js`, `utils/financePeriod.js`,
`utils/cashFlow.js` e `utils/financeOverview.js`.

## Contas a receber e a pagar

`FinanceiroContasView.vue` atende os dois tipos: os números por situação, a lista por vencimento e a conta aberta ao lado.
No celular a conta ocupa a tela, com o voltar em cima.

- **Números:** usam `totals` da API, que soma o período inteiro, não só o que já apareceu na lista. Vencidas, Vence hoje,
  A vencer e Recebido (ou Pago) fecham com o total. Clicar em um filtra; clicar de novo mostra tudo.
- **Pagas em parte e Canceladas** ficam no botão do período, junto com o profissional.
- **Lista:** Vencidas, Hoje, Esta semana, Até o fim do mês, meses seguintes e, no fim, o que já foi resolvido. Cresce ao descer.
  Em Recebido (ou Pago), as pagas em parte vêm depois, em grupo próprio, com o valor que já entrou.
  A API não separa tudo que a tela mostra; `accountRequests` (`utils/accounts.js`) monta os pedidos de cada filtro.
- **Endereço:** `dueStart`, `dueEnd`, `status` (`OVERDUE`, `TODAY`, `NEXT`, `OPEN`, `PAID`, `PARTIAL`, `CANCELED`), `professionalId` e
  `search`. `conta=<id>` abre uma conta, mesmo fora da lista.
- **Conta aberta** (`AccountDetail.vue`): registrar recebimento ou pagamento, comprovante e estorno de cada baixa; nos três pontos,
  Editar, Cancelar conta ou Reabrir, e Excluir. Cada ação só aparece com a permissão dela.
- **Vencida:** só a partir do dia seguinte ao vencimento. Conta parcial e vencida mostra as duas informações.
- **Cancelar e Reabrir:** conta com baixa não é cancelada; estorne antes. Cancelada precisa ser reaberta para editar.
- **Contas que se repetem:** ao editar ou excluir, a pessoa escolhe só esta ou também as próximas. Excluir as
  próximas encerra a repetição; as já pagas são mantidas.
- **Comprovante:** `ReceiptPicker` anexa PDF ou imagem de até 10 MB ao registrar a baixa ou depois, na conta aberta.
- **Nova conta e Editar** (`FinanceiroContaDrawer.vue`): identificação, valores e conferência. A categoria é criada, renomeada e
  apagada ali mesmo; apagar pergunta antes.
- **Registrar recebimento ou pagamento** (`FinanceiroBaixaDrawer.vue`): mostra o que falta e se o valor digitado quita a conta ou quanto ainda sobra; a barra só enche quando quita. O valor
  não passa do que falta.

Contrato: [Contas financeiras (API)](../../api-clinic/docs/FINANCEIRO_CONTAS.md).

Excluir fica disponível também para contas pagas, parciais e canceladas.
A confirmação informa que todas as baixas vinculadas serão estornadas
automaticamente, ajustando o saldo financeiro. Essa operação registra estornos no sistema; não
solicita reembolso em banco, cartão ou serviço de pagamento.

O frontend faz uma única solicitação `DELETE /v2/financeiro/contas/:id`.
O backend identifica as baixas ainda não estornadas, registra seus estornos e
exclui logicamente a conta, preservando o histórico e o autor.
Permissões, configuração do MongoDB, resposta, idempotência e limitações estão
em [Exclusão de contas financeiras](../../api-clinic/docs/FINANCEIRO_CONTAS.md).

Durante uma operação financeira a exclusão fica bloqueada, evitando cliques
repetidos. Cancelar a confirmação não chama a API. Em caso de sucesso, a lista é
recarregada; em caso de falha, a conta permanece na lista e o erro é exibido por
toast. Nenhum estorno é solicitado separadamente pelo navegador.
No MongoDB standalone, se a API informar falha parcial, repetir Excluir conclui
somente os estornos pendentes; os já gravados permanecem no histórico e não são
duplicados. Nesse estado a conta não aceita novas baixas até finalizar a exclusão.

## Caixa

`FinanceiroCaixaView.vue` mostra o dinheiro que entrou e saiu, agrupado por dia.

- **Saldo, Entrou, Saiu e o total de cada dia** vêm de `cash` do `resumo`, já sem os estornos, e valem para o período inteiro.
- **Entrada verde, saída vermelha.** O estorno vai para o lado contrário da conta: devolver um recebimento é saída.
- **Movimento aberto** (`CashMovement.vue`): dia, forma, de quem e a conta dele, com comprovante e estorno. Ver conta abre a conta
  no mês em que ela vence. Movimento de conta excluída continua no caixa, sem o link:
  o lado dele vem de `accountType`. Se a API não mandar, o estorno aparece em cinza e sem sinal.
- **Endereço:** `startDate`, `endDate` e `professionalId`. Aqui e em Contas, com uma data só o mês atual completa a outra.

## Filtro por profissional

Visão geral, A receber, A pagar e Caixa deixam escolher o profissional no botão do período quando a clínica tem mais de um
membro com papel `owner` ou `medico`, sem repetir o proprietário. Começa em **Todos** e fica no endereço. Quem já saiu da
clínica também aparece. Com um profissional escolhido, a visão geral avisa que as despesas da clínica não entram.

A API resolve o profissional pelo médico do atendimento vinculado à origem da
conta (`APPOINTMENT`) ou pelo destinatário explícito `PROFESSIONAL/userId`.
Lançamentos manuais sem esse vínculo aparecem somente em Todos os profissionais.
O caixa usa o vínculo da conta, preservando baixas de competências anteriores e
estornos de contas excluídas. Não há migração de dados nem mudança de permissões.

## Verificação

- `npm run test:financeiro`: visão geral, relatório, contas, caixa, profissional e formulários.
- `npm run build` e `npm run test:design-system`.
- Na API: `node --import tsx --test tests/financial-professional-filter.test.ts` e `npm run financeiro:test`.
- Prévia com dados inventados: `npm run dev:system-preview`, rotas `#/financeiro`, `#/financeiro/receber`, `#/financeiro/pagar` e
  `#/financeiro/caixa` (`tests/system-preview/finance.js`). As ações funcionam nela até recarregar a página.

Padrões visuais: [Regras de layout](regras-layout.md) e [Componentes compartilhados](componentes-compartilhados.md).
