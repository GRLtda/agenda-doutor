# Estoque

Cinco telas: Resumo (`/estoque`), Produtos (`/estoque/produtos`), Lotes, Movimentações e Kits. As regras de negócio são da
[API](../../api-clinic/docs/ESTOQUE_V2.md); aqui fica o que a tela mostra e de onde vem cada número.

## De onde vêm os números

- `useStockCatalog` busca **todos** os produtos e os lotes ativos e vencidos (100 por página, até o fim) e guarda em
  `useEstoqueStore().catalogo`. Quem troca de tela vê o que já tinha enquanto o novo chega. Ao sair da conta ou trocar de clínica,
  tudo é esvaziado. Registro repetido entre páginas conta uma vez só.
- As contas ficam em `src/utils/stock.js`, iguais em todas as telas. **Saldo** soma só lote dentro da validade; o vencido que
  ainda está na prateleira aparece separado.
- Situação do produto: Sem estoque, Abaixo do mínimo (saldo menor que o mínimo), Em dia e Inativo.
- Prazo do lote: Vencidos, até 30 dias, 31 a 90 e mais de 90. A validade é um dia do calendário, lida em UTC.
- **Não há valor em dinheiro**: a API não guarda custo nem preço de produto ou lote.

## Telas

- **Resumo:** o que precisa de atenção (vencido, sem estoque, abaixo do mínimo, a vencer em 30/60/90 dias), cada linha leva ao
  produto. Ao lado, quanto tempo ainda dura o que mais sai (saldo dividido pelo uso em pacientes dos últimos 30 dias, ou desde a chegada do produto se ela foi nesse período) e as últimas saídas.
- **Produtos:** os números filtram; a barra tem uma marca no mínimo. O produto abre ao lado, com lotes e quem mexeu.
  `/estoque/produtos/:id` (rota `estoque-produto-detalhe`) é a mesma tela com o produto aberto; se ele não existe, avisa e volta para a lista.
- **Lotes:** por mês de validade, vencidos primeiro. Lote vencido só pode ser descartado; baixa é para lote ativo.
  Descartar só muda a situação do lote: fica no Histórico de atividades e não gera movimentação.
- **Movimentações:** dia a dia, entrada verde e saída vermelha, com quem fez. `?produto=id` mostra um produto só.
- **Kits:** quantas vezes cada um ainda pode ser usado; quem manda é o produto que acaba primeiro (`kitCapacity`).
  "Selecionar" marca vários para desativar. Inativo não pode ser marcado.

Em espaço estreito (até 620px) a lista e o item aberto aparecem um por vez.

## Peças (`src/components/estoque`)

`StockPage` é a moldura (título, atualizar, botão principal), `StockNote` é o recado de vazio, erro e busca sem resultado,
`StockLevel` é a barra até o mínimo e `stockList.css` guarda o estilo comum das listas. `StockForms` reúne as janelas de produto,
entrada, baixa, descarte e exclusão: a tela chama pelo ref (`forms.entry(product)`) e recebe `changed`. No template, chame dentro
de uma função (`lot => forms.discard(lot)`): na primeira pintura o ref ainda é vazio. `KitFormDrawer` é a janela do kit.
`AmountField` é o campo de quantidade: mostra vírgula e entrega número.

## Avisos e regras

Excluir um produto pede confirmação; se ele tem saldo ou está em kit ativo, uma segunda confirmação mostra o impacto. Lote repetido
e quantidade quebrada aparecem no campo. Motivos da baixa (`EstoqueFormMovAdm`): Vencimento, Avaria, Ajuste de estoque
(`AJUSTE_INVENTARIO`) e Perda / Extravio (`PERDA`), iguais aos da API. Desativar kit sempre pede confirmação e avisa o resultado,
com o motivo quando algum falha. Ações aparecem só com `estoque.edit` e `estoque.baixa` ([permissões](permissoes.md)).

## Verificação

`npm run test:stock`: contas (`stock-math`), telas (`stock-screens`), kits, regras e formulários. Na prévia do sistema, os dados
inventados ficam em `tests/system-preview/stock.js`; `sessionStorage.estoque = 'vazio'` ou `'erro'` e recarregar mostra esses estados.
