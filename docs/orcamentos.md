# Orçamentos

Aba **Orçamentos** do paciente e a importação no atendimento.
Contrato da API: [Orçamentos na v2](../../api-clinic/docs/ORCAMENTOS_V2.md).

## Peças

| Arquivo | Função |
| --- | --- |
| `components/pages/pacientes/PatientBudgetsTab.vue` | Lista de um lado e orçamento aberto do outro, com a resposta do paciente e as ações |
| `components/modals/BudgetModal.vue` | Criar e editar, em etapas |
| `components/pages/orcamentos/BudgetPayments.vue` | Formas de pagamento |
| `components/modals/ImportBudgetModal.vue` | Importar no atendimento |
| `utils/budgets.js` | Rótulos, soma, vencimento e erros por campo |

## Pagamento

Cada forma tem valor, entrada, parcelas (só no crédito, até 12), vencimento e descrição.

- A tela mostra quanto falta distribuir ou quanto passou do total e o valor de cada parcela.
- A soma precisa bater com o total. Se os procedimentos mudarem, a divisão precisa ser refeita.
- Orçamento antigo, sem valor por forma, continua abrindo.

## Situação

- O orçamento aberto pergunta "O que o paciente respondeu?": **Aprovou** ou **Não fechou** (com motivo opcional), para quem tem `orcamentos.edit`. Depois dá para mudar a resposta nos três pontos.
- Vencido ganha o selo **Vencido** e não é aprovado sem nova validade: aparece **Mudar validade**.
- Mudar o total de um aprovado volta a proposta para rascunho.
- O importado mostra o link do atendimento em que foi usado. Não pode ser editado nem excluído na ficha.
- Se a lista não carregar, a aba mostra o motivo e **Tentar de novo**.

## No atendimento

- Rejeitado não pode ser importado. Vencido pede confirmação.
- Ao tocar em um orçamento, a janela mostra os procedimentos, o desconto dado no total e o valor final. Se a lista não carregar, há **Tentar de novo**.
- Ao importar, o checkout abre com as formas combinadas no orçamento.

## Itens

O item pode vir do catálogo ou ser avulso (nome e valor livres), e pode ser editado depois de incluído. O procedimento é
escolhido na lista com busca ([ChoiceList](componentes-compartilhados.md#choicelist)) e o total aparece embaixo das etapas 2 e 3
([MoneyLines](componentes-compartilhados.md#moneylines)). Nenhum valor aparece riscado: o desconto é escrito na linha do item.

## WhatsApp

Enviar pede `orcamentos.edit` e `marketing.enviar`, com o WhatsApp conectado, e pergunta antes. Quem não pode enviar vê **PDF** no lugar.
Se o PDF não for aceito e só o texto for enviado, o aviso diz isso.

## Valores

Sem `financeiro.valores`, a API não manda valores, descontos nem formas de pagamento. A tela esconde esses blocos e o PDF.

## Testes

`npm run test:attendance` (inclui `tests/budgets-ui.spec.js`) e, na API, `npm run test:budgets-v2`.

## Preço e desconto

O preço cheio vem da API, não da tela. Um valor combinado menor é aceito na edição e fica registrado como desconto;
maior que o preço cheio aparece como erro no campo. Regras em [Orçamentos na v2](../../api-clinic/docs/ORCAMENTOS_V2.md#regras).
