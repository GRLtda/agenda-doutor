# Orçamentos

Aba **Orçamentos** do paciente e a importação no atendimento.
Contrato da API: [Orçamentos na v2](../../api-clinic/docs/ORCAMENTOS_V2.md).

## Peças

| Arquivo | Função |
| --- | --- |
| `components/pages/pacientes/PatientBudgetsTab.vue` | Lista, situação e ações |
| `components/modals/BudgetModal.vue` | Criar e editar, em etapas |
| `components/pages/orcamentos/BudgetPayments.vue` | Formas de pagamento |
| `components/pages/orcamentos/BudgetDetailDrawer.vue` | Ver, aprovar e rejeitar |
| `components/modals/ImportBudgetModal.vue` | Importar no atendimento |
| `utils/budgets.js` | Rótulos, soma, vencimento e erros por campo |

## Pagamento

Cada forma tem valor, entrada, parcelas (só no crédito, até 12), vencimento e descrição.

- A tela mostra quanto falta distribuir ou quanto passou do total e o valor de cada parcela.
- A soma precisa bater com o total. Se os procedimentos mudarem, a divisão precisa ser refeita.
- Orçamento antigo, sem valor por forma, continua abrindo.

## Situação

- **Aprovar** e **Rejeitar** (com motivo opcional) ficam na lista e no detalhe, para quem tem `orcamentos.edit`.
- Vencido ganha o selo **Vencido** e não é aprovado sem nova validade.
- Mudar o total de um aprovado volta a proposta para rascunho.
- Ver abre qualquer orçamento, inclusive o importado, com o link do atendimento em que foi usado.

## No atendimento

- Rejeitado não pode ser importado. Vencido pede confirmação.
- Ao importar, o checkout abre com as formas combinadas no orçamento.

## Itens

O item pode vir do catálogo ou ser avulso (nome e valor livres), e pode ser editado depois de incluído.

## WhatsApp

Se o PDF não for aceito e só o texto for enviado, o aviso diz isso.

## Valores

Sem `financeiro.valores`, a API não manda valores, descontos nem formas de pagamento. A tela esconde esses blocos e o PDF.

## Testes

`npm run test:attendance` (inclui `tests/budgets-ui.spec.js`) e, na API, `npm run test:budgets-v2`.

## Preço e desconto

O preço cheio vem da API, não da tela. Um valor combinado menor é aceito na edição e fica registrado como desconto;
maior que o preço cheio aparece como erro no campo. Regras em [Orçamentos na v2](../../api-clinic/docs/ORCAMENTOS_V2.md#regras).
