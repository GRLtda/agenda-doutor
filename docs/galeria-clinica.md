# Galeria da clínica

A rota `/galeria` usa o espaçamento padrão do `DefaultLayout`, como as demais páginas de listagem. O cabeçalho fica acima de um painel de filtros; os arquivos aparecem em cartões e a paginação fica ao final do conteúdo. A rolagem pertence ao conteúdo principal do layout, inclusive em telas menores.

Os filtros de busca, categoria, tipo de arquivo, período e tags, assim como a abertura do arquivo e o acesso ao paciente, continuam disponíveis. A alteração é visual e não modifica os parâmetros enviados à API nem as permissões da galeria.

## Apresentação (cara de galeria)

- **Agrupada por mês** do envio (`Dezembro de 2026 · 15 itens`), preservando a ordem da API (mais recente primeiro) e a paginação: é uma linha do tempo visual, não uma pilha de arquivos. Arquivo sem data cai no grupo “Sem data”, por último.
- **Mosaico estilo galeria de fotos (mesma ideia do app Fotos do iPhone):** miniaturas quadradas `cover` encostadas (gap de 2–3px), sem moldura de cartão e **sem texto embaixo da foto** — nada de nome de paciente/tipo de atendimento como legenda permanente. A informação (paciente, atendimento, data, descrição e tags) mora no gradiente sobre a foto, visível só no hover/foco do mouse; em telas de toque o mosaico é só imagem e a informação completa abre no visualizador ao tocar. O nome do arquivo nunca aparece — o texto alternativo é a descrição ou um rótulo genérico.
- **Foto aberta com contexto:** o visualizador recebe a lista de fotos da página atual e mostra a tira de miniaturas embaixo (ativa destacada e sempre rolada para o centro), com posição “N de total · data” no cabeçalho. Dá para passar para a foto do lado por deslize, setas, teclado ou tocando na miniatura — a navegação fica dentro da página carregada, como na galeria do paciente.
- **Miniatura indisponível** (falha mesmo após a recuperação de URL): placeholder com ícone e “Imagem indisponível”/“Sem pré-visualização”, em vez do nome do arquivo como texto alternativo visível. O arquivo continua abrível pelo cartão.
- **Carregamento:** mosaico de esqueletos (`AppSkeleton`) na mesma distribuição da grade, sem tela de texto centralizada. **Vazio:** `AppEmptyState` compacto com `attachments-empty.svg` ([Estados vazios](estados-vazios.md)).
- **Celular:** 3 colunas de quadrados (4 em telas médias), e os filtros viram uma grade 2×2 (busca em largura cheia; categoria/tipo e período/tags lado a lado) em vez de tudo empilhado em largura cheia.

A paginação usa `AppPagination`, adaptando `pagination.totalPages` para
`totalPages` e mantendo o handler `changePage`. O resumo inclui o intervalo e
total de arquivos. Contratos e checklist em
[Componentes compartilhados](componentes-compartilhados.md).

O período usa `AppDateRangePicker`, compartilhado com Financeiro → A receber,
com botão "início até fim" e calendário de intervalo. Ao escolher as duas datas,
a galeria recarrega desde a primeira página e envia `from` e `to` no formato
`YYYY-MM-DD`; a ação Limpar período remove ambos os filtros.

Na largura de desktop, busca, categoria, tipo de arquivo, período e tags ficam na mesma linha. Em telas estreitas, os filtros se reorganizam para manter os controles utilizáveis.

Nomes de pacientes longos são abreviados com reticências nos cartões e no visualizador; o nome completo aparece ao passar o cursor. O visualizador também abre o atendimento vinculado pelo botão **Ir para o atendimento**, quando o arquivo possui paciente e atendimento identificados. O botão usa a rota existente `atendimento-em-andamento`.

As tags automáticas de categoria, tipo, contexto e análise geradas pela API, junto com as marcas da migração legada (`migrado` e `cloudinary-legacy`), ficam ocultas no `tag-row` das miniaturas, no campo Tags da pré-visualização e no seletor de tags. Cada opção visível do seletor tem uma caixa de seleção. A contagem `+N` considera apenas as tags visíveis. As tags continuam armazenadas e disponíveis para busca textual; o seletor envia apenas tags visíveis. Como a API combina tags automáticas e manuais em um único array, uma tag manual com o mesmo texto de uma automática também fica oculta nessas apresentações.

Para conferir, abra a galeria no desktop e no celular, compare o alinhamento do título e as margens com Pacientes e Procedimentos, e verifique filtros, cartões, modal e paginação. Use um paciente com nome longo para conferir as reticências e abra um arquivo vinculado a atendimento para testar o botão. Prévia isolada com dados fictícios (inclui uma miniatura quebrada de propósito): iniciar o Vite e abrir `/tests/fixtures/clinic-gallery-preview.html` (modos Desktop e Celular de 390px); o arquivo é só de desenvolvimento e não entra no build. Testes: `npm run test:uploads` e `npm run build`.

## Montagens

Ao salvar pelo editor de Imagens e montagem, o frontend envia `isMontage=true` no upload do anexo. A API adiciona `montagem` às tags e a classificação semântica correspondente no S3. A tag segue o tratamento das tags automáticas da galeria: fica oculta nos cartões, na pré-visualização e no seletor da galeria, mas permanece armazenada e pesquisável. Em Imagens e montagem, onde as tags dos anexos são exibidas, ela aparece entre as tags e filtros existentes. A classificação não depende do nome do arquivo e funciona também após compressão. Arquivos anteriores não são alterados.

Verifique criar e salvar uma montagem, reabrir o atendimento e conferir `montagem` nas tags do anexo. Busque por montagem na galeria. Repita com compressão e confirme que um upload comum não recebe a tag. Contrato: [Tags de montagens](../../api-clinic/docs/TAGS_MONTAGENS.md).
