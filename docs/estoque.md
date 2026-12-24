# Estoque

## Listagens e tabelas

Produtos (`/estoque/produtos`), Lotes (`/estoque/lotes`) e Movimentações
(`/estoque/movimentacoes`) seguem o [modelo de Pacientes](listagem-pacientes.md).
`StockTableList` reutiliza `AppTableList` e `AppPagination`: filtros dentro do
painel branco, cabeçalho cinza suave de 44px, texto sem caixa alta, peso 500,
células com padding de 1rem por 1,25rem e ações alinhadas à direita.
Os seletores mostram ícone e prefixo dentro do controle. Limpar permanece
visível com 88px e desabilitado quando não há filtros. Em Produtos, a busca
continua sendo aplicada com Enter; seletores aplicam imediatamente.
Mudar filtros retorna à primeira página, inclusive em Lotes e Movimentações.

O painel preenche a altura disponível mesmo com poucos registros. A rolagem
vertical e horizontal fica no conteúdo, mantendo cabeçalho fixo e paginação
fora da rolagem. Até 768px, as três listagens usam os cards existentes com
fundo branco, borda completa, raio de 12px e intervalo de .75rem. Filtros,
fundo e paginação se integram à página como em Pacientes; o rodapé móvel
mantém anterior, campo de página/total e próxima. Novo produto mostra apenas
o ícone no celular, com nome acessível. Os filtros ficam em uma coluna.

Carregamento usa `AppSkeleton` no lugar das linhas/cards. Falhas de consulta
aparecem no painel com Tentar novamente, preservando filtros/página, e não
são apresentadas como ausência de cadastros. Vazios usam `StockDashboardEmpty`
com a ilustração local do estoque e distinguem ausência de dados de filtros
sem resultado, sem duplicar a ação de cadastro do cabeçalho.

Todas as tabelas do estoque usam `StockTableList` (que envolve o `AppTableList`):
Produtos, Lotes, Movimentações, **Kits** e os **Lotes do detalhe do produto**. Kits é
uma tabela (caixa de seleção, Kit, Itens, Status e Ações com menu Editar/Desativar); clicar
na linha (ou Enter/Espaço) expande os insumos do kit logo abaixo, e a paginação é a compartilhada. No celular a coluna Itens
some e a contagem aparece sob o nome do kit.

**Seleção em lote (Kits):** marque kits (caixa por linha ou no cabeçalho) e a barra flutua
no centro do rodapé da janela com "N kits selecionados", "Limpar seleção" e "Ações ▾ › Desativar
kits". Desativar, em um kit ou em vários, sempre pede confirmação (`AppConfirmDialog`),
desativa um a um pela rota já existente (`DELETE` do kit, que apenas marca como inativo; nenhuma
rota nova) e avisa o resultado: "2 kits desativados."; se algum falhar, "Não foi possível
desativar N kits." com o motivo devolvido pela API. Kits já inativos na seleção são ignorados
(se todos forem inativos, o aviso diz isso). A seleção some ao concluir e quando o kit sai da
página. O `StockTableList` aceita `selectable`, `items`, `v-model:selected-keys`,
`selection-item-singular/plural` e o slot `#selection-actions`, repassados ao `AppTableList`,
e o slot padrão recebe `isSelected`, `selectRow`, `selectAll`, `allSelected` e `someSelected`.
O `StockTableList` só mostra a faixa de filtros quando a tela passa o slot `filters`
(o detalhe do produto não tem). Nova tabela do estoque deve usar o mesmo componente,
nunca `<table>` solta.
Produtos mantém 20 registros por página; Lotes e Movimentações, 25; Kits, 20.
As consultas, permissões e confirmações das ações de negócio permanecem as
existentes. Só Kits tem seleção em lote por enquanto; Produtos, Lotes e Movimentações não (a barra
de seleção é a [AppTableSelectionBar](componentes-compartilhados.md#apptableselectionbar)).

### Verificação das listagens

`npm run test:stock` inclui `stock-kits.spec.js` (tabela de Kits, expansão, erro, vazio e desativação em lote),
`stock-selection-bar.spec.js` (barra de seleção flutuante no `<body>`) e
`stock-table-list.spec.js`: filtros no painel,
evento da paginação compartilhada, skeleton, vazio com ilustração e erro com
nova tentativa. Com `npm run dev`, abra
`/tests/fixtures/stock-tables-preview.html`: dados fictícios sem chamadas à API,
links para as três telas e controles para dados, vazio, carregamento e erro.
O parâmetro `desktop=1` mostra uma prévia reduzida em iframe de 1440×900.
Conferir desktop/celular, cabeçalho fixo, rolagem interna, menus, paginação,
filtros após mudar de página e estados sem registros. No aplicativo autenticado,
verificar edição, cadastro, exclusão e descarte com dados de teste.

## Resumo do estoque

A rota `/estoque` (`EstoqueDashboardView`) segue a apresentação de
Financeiro → Resumo: título e descrição, controles compartilhados, quatro
indicadores com `FinanceSummaryCard`, painéis brancos com borda discreta,
sombra leve e espaçamento uniforme. Valores usam peso 500; títulos de seção
usam 600; descrições usam 400. Cards estáticos não mudam de borda nem saltam
ao passar o mouse. Indicadores reutilizam a aparência do `FinanceSummaryCard`
também no hover, sem contorno ou sombra adicional exclusiva do estoque;
a navegação conserva cursor e foco visível por teclado.

## Avisos e regras

As regras são da [API](../../api-clinic/docs/ESTOQUE_V2.md). Excluir um produto pede confirmação; se ele tem saldo ou está
em kit ativo, uma segunda confirmação mostra o impacto. Lote repetido e quantidade quebrada aparecem no campo.
Kits só busca os produtos ao abrir o formulário.

## Dados e navegação

A consulta permanece `GET /v2/estoque/alertas/dashboard?dias=30`, via
`useEstoqueStore.fetchDashboardSummary`. O filtro aceita 30, 60 e 90 dias e
afeta os vencimentos. O `StyledSelect` usa seu slot `prefix` com ícone de
relógio e texto “Vencimento”; as opções são “30 dias”, “60 dias” e “90 dias”.
Atualizar repete a consulta. Seletor e botão têm 44px de altura, raio de
12px, borda e sombra equivalentes, com ajuste local no botão compartilhado.
Durante carregamento,
filtro, atualização e atalhos dos indicadores ficam desabilitados; o layout
é preservado com `AppSkeleton` e o carregamento de `FinanceSummaryCard`.
Falha apresenta mensagem e nova tentativa no painel, sem exibir zeros ou
mensagens de estoque saudável como se a consulta tivesse sido bem-sucedida.

Os indicadores mostram produtos cadastrados, lotes ativos, quantidade de
produtos na lista de estoque mínimo e quantidade de lotes na lista de
vencimentos retornada pela consulta. Os dois últimos são contagens dessas
listas, não novos totais calculados pelo servidor. Catálogo e estoque mínimo
abrem Produtos; lotes ativos e vencimentos abrem Lotes. O cabeçalho contém
somente o filtro e a atualização, sem atalho para kits e receitas.
“Ver todas” no painel de movimentações abre a
listagem correspondente. Não há faixa de gerenciamento no rodapé. Alertas de reposição
abrem o detalhe do produto; vencimentos abrem a listagem de lotes.

Não houve alteração nas rotas, contratos, permissões, autenticação ou regras
de armazenamento. O painel apenas consulta dados e navega pelas rotas existentes.

## Indicador e gráficos

O velocímetro de saúde é um semicírculo SVG com traço de 11px, pontas arredondadas,
escala de 0 a 100, valor com peso 500 e classificação em um selo discreto.
O valor continua vindo de `healthScore` do backend, limitado visualmente a
0–100. Preserva as classificações: Excelente a partir de 80, Bom a partir
de 60, Regular a partir de 40 e Crítico abaixo de 40. Cores suaves preservam
as faixas anteriores de verde/atenção/crítico (80 e 50), usando o azul da marca
para a faixa saudável. Quando não há produtos, apresenta “Sem dados” e não
classifica o estoque como excelente. Usa semântica de medidor e respeita
movimento reduzido, sem GSAP nem seletores globais para animar o painel.

Movimentações usa `Bar` do Vue Chart.js, com entradas azuis e saídas cinza-azul,
totais acima do gráfico e tooltip nativo. Entradas leem `--azul-principal`
ao montar o painel, com fallback `#0057FF`. Mantém os últimos sete dias e as
chaves `YYYY-MM-DD` calculadas por ISO, como na implementação anterior.
Agrupa `ENTRADA` e todos os tipos iniciados por `SAIDA`; valores ausentes
entram como zero. Sem movimentos no período, mostra o estado vazio.
Categorias exibem nome, quantidade e proporção do total retornado, em vez
da escala mínima arbitrária anterior. Nomes longos quebram linha; a lista
tem rolagem interna quando necessário. As barras usam `--azul-principal`,
com 8px de altura; nomes das categorias usam texto de 13px em `#334155`.
Descrições dos alertas, do medidor e dos vazios usam `#64748b` para melhorar
o contraste sem aumentar o peso da fonte.

## Estados vazios e responsividade

`StockDashboardEmpty` reutiliza `AppEmptyState` com o SVG local
`stock-dashboard-empty.svg`: caixa e ficha em branco e azuis suaves, sem
emojis. A arte é decorativa e usa as variáveis `--empty-*` do padrão de
[Estados vazios](estados-vazios.md). Títulos e descrições são compactos,
centralizados no espaço útil de cada painel. Os vazios só aparecem após
consulta bem-sucedida. Não injete SVG recebido de usuários nesse componente.

Em telas amplas, indicadores ficam em quatro colunas e saúde, movimentações
e categorias ficam lado a lado. Em larguras intermediárias, categorias ocupam
uma linha própria. No celular, painéis e alertas ficam em uma coluna; abaixo
de 420px, indicadores e controles também ficam em uma coluna. Há rolagem
vertical natural, sem esconder textos ou exigir rolagem horizontal.

No celular, textos têm no mínimo 12px e ações (excluir lote, baixa, nova entrada, paciente da movimentação) têm 44px de altura.

## Verificação

Execute `npm run test:stock`. A suíte monta o painel, simulando store, router
e gráfico: verifica carregamento, erro e nova tentativa, filtro de dias,
navegação, ausência de saúde fictícia sem produtos, proporção das categorias,
agregação de saídas e alertas. Não substitui teste com backend real.

Com `npm run dev`, abra `/tests/fixtures/stock-dashboard-preview.html`.
A prévia monta os componentes reais com dados fictícios, sem chamadas à API;
oferece estados com dados, vazio, carregamento e erro, além de um iframe de
375px para verificar as regras responsivas. Confira o gráfico e seus tooltips,
velocímetro, títulos longos, foco pelo teclado, filtro 30/60/90, erro e nova
tentativa. No aplicativo autenticado, confira as contagens retornadas e os
destinos dos links com as permissões da sessão.

## Baixa administrativa e descrição

Motivos da baixa (`EstoqueFormMovAdm`): Vencimento, Avaria, Ajuste de estoque (`AJUSTE_INVENTARIO`) e Perda / Extravio
(`PERDA`), iguais aos da API. Erro de motivo ou quantidade aparece no campo. Produto e kit têm **Descrição**, opcional.
Teste: `tests/stock-forms.spec.js`, em `npm run test:stock`.
