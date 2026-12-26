# Galeria da clínica

A rota `/galeria` (`ClinicGalleryView.vue`) junta as fotos e os arquivos de todos os pacientes, em fundo branco. O topo segue o [padrão das telas novas](Design%20System/padrao-das-telas.md); o mosaico por mês e o visualizador são os mesmos de antes, por escolha do dono.

## Topo, busca e filtros

- **Título** com o total ao lado ("72 itens", do que está filtrado) e uma frase embaixo. O total some enquanto carrega e quando não há nada.
- **Lupa** (`PatientSearch`) que abre no lugar: paciente, tag ou descrição. A tecla `/` leva até ela. No celular, aberta, fica com a linha do título.
- **Filtrar** (`GalleryFilter.vue`, o mesmo da galeria do paciente): tags, quando, categoria e tipo. Só aqui ele recebe `category`, `category-options`, `tag-mode` (com duas ou mais tags: "Qualquer uma" ou "Todas juntas") e `tag-limit` (oito tags à vista; o resto em "Mais").
- **Filtros em uso** (`AppliedFilters.vue`): uma linha discreta embaixo do topo, só quando há filtro. Tocar tira aquele; "Limpar" tira todos.
- A tela começa em Imagens e Fotos. Em Documentos e Tudo, o tipo passa a Todos. Trocar categoria ou tipo limpa as tags, porque cada um tem as suas.
- **Período:** `clinicDateRange` (`src/api/gallery.js`) envia `from` no início do primeiro dia e `to` no último, que o servidor completa até o fim do dia no horário de Brasília. Se o período chega a hoje, `to` não vai. Escolhido por atalho, o filtro em uso mostra o nome dele ("Últimos 30 dias").

## Carregar

A galeria cresce ao descer, de 30 em 30 (não há mais números de página). O store junta a próxima parte sem repetir arquivo e descarta a resposta de um filtro que já mudou. O último mês só mostra o total quando está completo. Se a próxima parte falhar, as fotos ficam e aparece "Não carregou. Tentar de novo"; se a primeira falhar, a tela diz o motivo em vez de parecer vazia.

## Apresentação (cara de galeria)

- **Agrupada por mês** do envio (`Dezembro de 2026 · 15 itens`), preservando a ordem da API (mais recente primeiro): é uma linha do tempo visual, não uma pilha de arquivos. Arquivo sem data cai no grupo “Sem data”, por último.
- **Mosaico estilo galeria de fotos (mesma ideia do app Fotos do iPhone):** miniaturas quadradas `cover` encostadas (gap de 2–3px), sem moldura de cartão e **sem texto embaixo da foto** — nada de nome de paciente/tipo de atendimento como legenda permanente. A informação (paciente, atendimento, data, descrição e tags) mora no gradiente sobre a foto, visível só no hover/foco do mouse; em telas de toque o mosaico é só imagem e a informação completa abre no visualizador ao tocar. O nome do arquivo nunca aparece — o texto alternativo é a descrição ou um rótulo genérico.
- **Foto aberta com contexto:** o visualizador recebe as fotos já carregadas e mostra a tira de miniaturas embaixo (ativa destacada e sempre rolada para o centro), com posição “N de total · data” no cabeçalho (só com Fotos, o total é o da busca inteira; com outros tipos, o das fotos já carregadas). Dá para passar para a foto do lado por deslize, setas, teclado ou tocando na miniatura — perto do fim, a próxima parte é buscada sozinha.
- **Miniatura indisponível** (falha mesmo após a recuperação de URL): placeholder com ícone e “Imagem indisponível”/“Sem pré-visualização”, em vez do nome do arquivo como texto alternativo visível. O arquivo continua abrível pelo cartão.
- **Carregamento:** mosaico de esqueletos (`AppSkeleton`) na mesma distribuição da grade, sem tela de texto centralizada. **Vazio:** `AppEmptyState` compacto com `attachments-empty.svg` ([Estados vazios](estados-vazios.md)).
- **Celular:** 3 colunas de quadrados (4 em telas médias), topo em duas linhas e filtros numa gaveta, com o mosaico já na primeira tela.

Nomes de pacientes longos são abreviados com reticências nos cartões e no visualizador; o nome completo aparece ao passar o cursor. O visualizador também abre o atendimento vinculado pelo botão **Ir para o atendimento**, quando o arquivo possui paciente e atendimento identificados. O botão usa a rota existente `atendimento-em-andamento`.

As tags automáticas de categoria, tipo, contexto e análise geradas pela API, junto com as marcas da migração legada (`migrado` e `cloudinary-legacy`), ficam ocultas no `tag-row` das miniaturas, no campo Tags da pré-visualização e no seletor de tags. A contagem `+N` considera apenas as tags visíveis. As tags continuam armazenadas e disponíveis para busca textual; o seletor envia apenas tags visíveis. Como a API combina tags automáticas e manuais em um único array, uma tag manual com o mesmo texto de uma automática também fica oculta nessas apresentações.

Para conferir, rode `npm run dev:system-preview` e abra `/app.html#/galeria` (76 arquivos inventados, com uma miniatura quebrada de propósito). Testes: `npm run test:uploads` (`tests/uploads-clinic-gallery.spec.js`).

## Montagens

Ao salvar pelo editor de Imagens e montagem, o frontend envia `isMontage=true` no upload do anexo. A API adiciona `montagem` às tags e a classificação semântica correspondente no S3. A tag segue o tratamento das tags automáticas da galeria: fica oculta nos cartões, na pré-visualização e no seletor da galeria, mas permanece armazenada e pesquisável. Em Imagens e montagem, onde as tags dos anexos são exibidas, ela aparece entre as tags e filtros existentes. A classificação não depende do nome do arquivo e funciona também após compressão. Arquivos anteriores não são alterados.

Verifique criar e salvar uma montagem, reabrir o atendimento e conferir `montagem` nas tags do anexo. Busque por montagem na galeria. Repita com compressão e confirme que um upload comum não recebe a tag. Contrato: [Tags de montagens](../../api-clinic/docs/TAGS_MONTAGENS.md).
