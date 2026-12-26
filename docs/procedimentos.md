# Procedimentos

Tela `/procedimentos` (`procedimentos.view`): o que a clínica oferece, por quanto e quanto sobra.

| Parte | Arquivo |
| --- | --- |
| Tela, busca, seleção, exclusão | `src/views/pages/procedimentos/ProceduresListView.vue` |
| Total e quadros por categoria | `src/components/pages/procedimentos/ProcedureCategories.vue` |
| Procedimento aberto | `src/components/pages/procedimentos/ProcedureDetail.vue` |
| Para onde vai o preço (aberto e prévia da janela) | `src/components/pages/procedimentos/ProcedureSplit.vue` |
| Janela de criar e editar | `src/components/pages/procedimentos/ProcedureFormDrawer.vue` ([etapas](sidebar-etapas.md)) |
| Contas, categorias e busca | `src/utils/procedureCatalog.js` |

## Como funciona

- A lista vem inteira (`GET /v2/procedures`, todas as páginas) e é separada, filtrada e buscada na própria tela.
- **Categorias:** da maior para a menor, “Sem categoria” no fim. Maiúscula, acento e espaço não criam categoria nova. Até seis quadros; acima disso, as cinco maiores e “Outras”. A cor vem do nome, sem repetir entre os quadros à vista. Com uma categoria só, os quadros não aparecem.
- **Busca:** nome, categoria ou descrição, dentro da categoria escolhida.
- **Aberto:** o primeiro já vem aberto em tela larga. Em até 620px de espaço, abre no toque e toma a tela.
- **Depois de salvar:** em tela larga o procedimento fica aberto e à vista; o filtro só sai se o esconderia. `?create=1` abre a janela.
- **Salvar sem nome ou preço:** a janela volta para a etapa e mostra o erro no campo.
- **Excluir** pergunta antes. É exclusão lógica: atendimentos e orçamentos antigos não mudam.

## Quanto sobra

Preço menos custo menos comissão, para uma aplicação, igual à API (`procedure-cost.helper.js`). O valor não aparece quando seria engano:

- sem custo cadastrado: convida a informar o custo (o cadastro guarda 0 quando ninguém preenche, então não dá para separar “custo zero” de “não informado”);
- preço e custo em medidas diferentes (preço por mL e custo fechado, por exemplo), ou comissão fixa com preço por unidade: depende da quantidade usada.

O custo do estoque não entra nesta conta: os produtos do kit aparecem só com a quantidade.

## Permissões

- Preço: todos que veem a tela. Custo, comissão e sobra: `financeiro.valores`.
- Novo e Editar: `procedimentos.edit`. Excluir: `procedimentos.delete`.
- Produtos usados: `estoque.view`. Só kits ativos contam. Se os kits não carregarem, a tela avisa, sem dizer que não há kit.

## O que a API não tem

Duração e ativo/inativo não existem no cadastro, por isso não aparecem.

## Testes

`npm run test:auth` (`tests/auth-access-procedures.spec.js` e `tests/auth-access-procedures-list.spec.js`).
