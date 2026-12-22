# Galeria dos pacientes

A aba Galeria do paciente permite enviar fotos sem atendimento, criar pastas personalizadas, renomear/excluir pastas e mover arquivos individualmente ou em lote. A navegação contém apenas Todas as fotos e Minhas pastas: Todas as fotos inclui também as imagens já organizadas em pastas. O nome da pasta aparece como título somente ao abrir uma pasta. O filtro de tipo mantém o acesso aos documentos existentes.

O cabeçalho da aba é o `PatientTabHeader` das demais abas ([Detalhes do paciente](detalhes-paciente.md#cabeçalho-das-abas)): ícone de pasta, título **Galeria** e subtítulo "Fotos, evolução e documentos em um só lugar.", com **Nova pasta** (`outline`) e **Adicionar fotos** (`primary`) à direita, ambos `AppButton` `sm` e sempre disponíveis. Todos os botões de texto da galeria (selecionar, mover, excluir, tentar novamente, rodapé do seletor e diálogos) são `AppButton`; não crie botão com classe própria. Dentro do seletor de fotos do atendimento (`picker`) o cabeçalho não aparece.

As duas abas internas (Todas as fotos e Minhas pastas) mantêm o mesmo peso (500) e tamanho de fonte ativas ou não; só a cor e o fundo mudam. Antes, a aba ativa ficava em negrito e a largura dela e da vizinha mudava a cada troca.

A busca por nome, descrição e tags é feita na API antes da paginação, junto com os filtros de período, tipo e pasta. O tipo usa `StyledSelect`, as tags usam `StyledMultiSelect` e o período usa `AppDateRangePicker`. O período considera o início/fim do dia no fuso do navegador e envia instantes ISO; o limite final é exclusivo. Trocar de paciente cancela a consulta anterior e limpa a seleção. A paginação só aparece com mais de uma página e usa uma única navegação, sem repetir o campo de salto de página.

O envio aceita PNG, JPG, WebP, HEIC e HEIF, com a tela de enviar descrita em [Enviar fotos](#enviar-fotos). É possível selecionar ou arrastar até 100 fotos por lote. Esse limite é por envio; não limita a quantidade total do paciente. PNG, JPG e WebP acima de 10 MB passam por compressão compartilhada com o atendimento. HEIC e HEIF aceitam até 10 MB e 54 megapixels. A prévia é processada no navegador em segundo plano, uma por vez. Se a prévia falhar, a API ainda pode validar o arquivo no envio. O upload envia o arquivo original. O servidor aplica a orientação, salva o original privado e gera WebP e miniatura no mesmo item da galeria. Visualização e download usam a versão compatível. Na montagem, a imagem local entra na composição e somente o JPG resultante é enviado. O progresso aguarda persistência no servidor; falhas parciais podem ser reenviadas sem repetir os sucessos. A API respeita a cota da clínica e gera miniaturas também para fotos enviadas sem atendimento.

Em Imagens e montagem, o atendimento mantém envio, arraste e montagens. A pasta é escolhida na própria tela de enviar (não há mais um campo fixo de pasta na aba). Escolher da galeria e Criar montagem estão descritos em [Escolher fotos da galeria](#escolher-fotos-da-galeria) e [Criar montagem](#criar-montagem). A API aplica esse limite atomicamente, inclusive em envios simultâneos.

O visualizador (ver [Ver foto](#ver-foto)) inclui zoom, movimento da imagem ampliada, anterior/próxima entre as imagens da página e navegação pelas setas. Quando o endereço preferido falha, ele percorre os demais endereços já devolvidos para o mesmo arquivo (original, legado, assinado e miniatura), renova a consulta e só então declara indisponibilidade. No visualizador aberto, se a resposta contém bytes JPEG, PNG, GIF ou WebP com um tipo declarado diferente, a imagem é reapresentada com o tipo reconhecido, sem enviar a sessão para o armazenamento. Conteúdo que não é imagem continua com erro. A data histórica já exibida não é substituída. As miniaturas percorrem os mesmos endereços e oferecem recarregamento após falha; a releitura dos bytes fica restrita à imagem aberta. O atendimento de origem aparece separado dos atendimentos que utilizam a foto.


## Enviar fotos

`PhotoViewerUpload.vue` é a mesma tela na galeria e no atendimento: palco claro com a foto, miniaturas abaixo e painel à direita. No celular (até 768 px) ocupa a tela inteira, o painel vem abaixo das miniaturas e o rodapé tem Cancelar e Enviar.

- **Pasta opcional.** Começa em "Sem pasta" (as fotos ficam só em Todas as fotos). O seletor (`GalleryFolderPicker.vue`) busca, lista as pastas com quantidade e data da última foto, e cria uma pasta ali mesmo. No celular abre como folha "Salvar em". A pasta vale para o lote inteiro. Dentro de uma pasta da galeria, o envio já começa nela.
- **Pasta lembrada.** Com uma pasta escolhida aparece "Manter nesta pasta" (ligado por padrão). Ligado, o próximo envio do mesmo paciente começa nessa pasta, com o aviso "Lembrada do último envio" e o atalho "Enviar sem pasta". Desligado, o próximo envio começa sem pasta. A lembrança fica neste navegador, por paciente (`localStorage`, chave `agenda:gallery-folder:<pacienteId>`). Se a pasta lembrada foi excluída, a tela volta para sem pasta e esquece a lembrança.
- **Por foto.** Descrição, Ângulo (Frontal, 3/4 esq., 3/4 dir., Perfil esq., Perfil dir.), Momento (Antes, Depois, Retorno) e "Outra tag" (até 20 caracteres). "Usar estas tags nas N fotos" copia as tags da foto atual para o lote. As tags são gravadas em minúsculas (`frontal`, `tres-quartos-esquerdo`, `antes`…); a tela mostra o rótulo.
- **Miniaturas.** Arrastar reordena (a ordem é a do envio), o X tira a foto do lote e "Mais fotos" adiciona respeitando as vagas restantes.
- **Fechar.** Com fotos no lote, fechar (X, Cancelar, Esc ou clique fora) troca o rodapé por "Descartar as N fotos? Nada foi enviado ainda." com "Continuar editando" e "Descartar". Não usa `window.confirm`.

As regras sem Vue (rótulos, tag nova, pasta lembrada, sugestões de comparar) ficam em `src/utils/galleryPhoto.js`; os testes estão em `tests/uploads-photo-screens.spec.js`.

## Ver foto

`MediaViewerModal.vue` abre por cima da página em tela clara, na galeria, no atendimento e na galeria da clínica.

- **Palco.** Zoom (botões, roda do mouse, duplo clique), arrastar a foto ampliada, girar, tela cheia e anterior/próxima (setas, teclado e deslizar no celular). Abaixo, a tira com as fotos da lista atual (pasta, Todas as fotos, resultados da busca ou Neste atendimento).
- **Painel.** Descrição e tags editáveis (Enter salva, Esc cancela; as tags automáticas não aparecem nem são apagadas), mover para outra pasta, "Comparar com outra data" (até 3 fotos de outros dias, do mesmo ângulo quando a foto tem ângulo, da mais antiga para a mais nova), atendimento de origem e os que usam a foto, e dados do arquivo (data, quem enviou, tamanho, nome). Uma falha ao salvar desfaz a mudança na tela e avisa.
- **Comparar.** Antes e depois lado a lado ou com divisória deslizante. Zoom, posição e giro valem para as duas fotos. "Trocar foto" deixa escolher a foto de antes na tira. No celular o modo é a divisória: arrastar o dedo na foto move a divisória, dois dedos aproximam e, com zoom, um dedo move as fotos. As datas ficam curtas (dd/mm/aa) e o botão de trocar abre ali mesmo a lista de fotos para escolher a de antes.
- **Celular.** Barra inferior com Detalhes, Comparar, Mover e Baixar; os detalhes abrem como folha **ancorada acima dessa barra** (altura máxima entre o cabeçalho e a barra), para a última seção nunca ficar cortada atrás dela. A tira de miniaturas continua visível (compacta, sem o rótulo da lista) logo acima da barra quando a folha está fechada, com a foto atual destacada e rolada para o centro ao deslizar entre fotos — substitui as bolinhas de posição.
- **Somente leitura.** Sem paciente (galeria da clínica) ou com o atendimento bloqueado, o painel só mostra os dados. Excluir aparece apenas na galeria do paciente e passa pela confirmação de exclusão da galeria. No atendimento, o botão de voltar diz "Atendimento" e as edições valem na hora no anexo.

A edição usa `PATCH /v2/gallery/patient/:patientId/files/:uploadId` (documentado na API em `docs/GALERIA_PACIENTES.md`).

## Escolher fotos da galeria

`GalleryPickerModal.vue` abre a galeria do paciente em modo seletor (`PatientGalleryWorkspace` com `picker`) na mesma moldura clara das telas de enviar e ver foto. No celular ocupa a tela inteira.

- Tocar numa foto escolhe ou tira. O número no canto é a ordem em que as fotos entram no atendimento. A lupa abre a foto no visualizador, só para ver.
- As fotos já anexadas aparecem esmaecidas com "Já anexada" e não podem ser escolhidas.
- O rodapé mostra as miniaturas escolhidas (tocar tira), quantas cabem ainda entre os 40 anexos, Limpar, Cancelar e "Anexar N fotos". Passar do limite mostra "Cabem só mais N fotos neste atendimento." no rodapé, sem esconder a grade.
- Anexar envia só os IDs, sem novo upload. A API aplica o limite de forma atômica.

## Criar montagem

`MontageEditor.vue` junta de 2 a 4 fotos em uma imagem JPG nova, salva como foto do atendimento. A tela é clara: prévia à esquerda e painel à direita. No celular a prévia ocupa a maior parte da tela e o painel embaixo vira abas (Fotos, Ajustar, Layout, Acabamento). Tocar numa foto da montagem abre Ajustar; tocar num espaço vazio abre Fotos.

- **Layout e formato.** Seis layouts (lado a lado, uma sobre a outra, três lado a lado, uma em cima e duas embaixo, duas em cima e uma embaixo, grade de quatro) e três formatos: Quadrado 1080×1080, Retrato 1080×1440 e Stories 1080×1920. Trocar o layout mantém as fotos na mesma ordem.
- **Fotos.** O painel lista as fotos do atendimento. Tocar põe a foto no espaço escolhido (ou no próximo vazio) e tocar de novo tira. No computador também dá para arrastar a foto até o espaço. "Do computador" usa uma foto do aparelho. As fotos selecionadas na grade antes de abrir já entram nos espaços.
- **Enquadrar.** Arrastar move a foto dentro do espaço. A roda do mouse, a pinça ou o controle "Foto N" aproximam (100% a 300%). Também há Centralizar, trocar de lugar com o espaço ao lado e Tirar.
- **Acabamento.** Espaço branco entre as fotos, data e momento (Antes, Depois, Retorno) em cada foto, logo da clínica (quando houver) e "Também baixar neste aparelho".
- **Fechar.** Com alguma foto nos espaços, fechar troca o rodapé por "Descartar a montagem? Nada foi salvo ainda.".
- A prévia e a imagem final usam as mesmas contas (`src/utils/montage.js`), então o enquadramento na tela é o que sai no arquivo. As fotos são baixadas como arquivo antes de desenhar, para o navegador permitir gerar a imagem.

Testes: `tests/uploads-montage.spec.js` e o seletor em `tests/uploads-gallery.spec.js`.

## Preservação e exclusão

- Mover uma foto altera apenas sua pasta; mantém o arquivo e os vínculos clínicos.
- Excluir uma pasta preserva os arquivos em Todas as fotos, sem vínculo com a pasta excluída.
- Desvincular uma foto de um atendimento preserva o arquivo na galeria, mesmo após retirar o último vínculo.
- Excluir definitivamente é uma ação separada, bloqueada enquanto houver referências em prontuários. A API devolve os vínculos impeditivos.
- Excluir um atendimento preserva suas fotos e salva uma descrição da origem para consulta após a remoção do agendamento.
- Atendimentos cancelados, realizados e não comparecidos bloqueiam alterações de anexos no servidor. Reorganizar uma pasta não altera o prontuário.

O destino dos uploads usa `GalleryFolderSelect` com `StyledSelect`. No editor de fotos, o campo e o menu usam a aparência escura. A lista atualiza ao abrir sem desabilitar ou fechar o seletor durante a consulta. Menus compartilhados abrem dentro do diálogo quando usados em modais, para não ficarem atrás dele.

Os cartões de pastas usam o ícone original `folder-icon-macos.webp`. Renomear e Excluir pasta aparecem no menu de contexto ao clicar com o botão direito, também acessível por Shift+F10 ou pela tecla de menu. Escape ou clique fora fecha o menu. Busca e Selecionar seguem a altura de 40 px e o raio de 0,75 rem dos dropdowns da galeria.

Pastas têm um nível. Não há migração dos objetos S3: arquivos antigos sem pasta continuam acessíveis em Todas as fotos. Documentos e marcadores de montagem são preservados.

## Ativação e verificação

Publicar primeiro a API compatível, executar `npm run gallery:create-indexes` no projeto `api-agendadoutor` com o banco de destino configurado e depois publicar o frontend. O comando cria/verifica índices; não move nem exclui arquivos. Não executar contra um banco de produção apenas para conferir o desenvolvimento local.

Verificações automatizadas:

- API: `npm run test:gallery`.
- Armazenamento: `npm run storage:test`.
- Frontend: `npm run test:uploads` e `npm run build`.

Prévia isolada: iniciar o Vite e abrir `/tests/fixtures/gallery-preview.html`. A página usa dados fictícios e um adaptador em memória, oferecendo modos Galeria, Atendimento e Celular. Esse arquivo é uma fixture de desenvolvimento e não é incluído no build normal.

Conferir manualmente: galeria vazia, seleção e arraste, fotos grandes, falha parcial, pastas vazias, exclusão de pasta com conteúdo, busca fora da primeira página, escolha de fotos existentes, montagens, atendimento encerrado, documentos, URLs expiradas, nomes longos e largura de celular.

Nesta entrega, a conferência visual por automação foi interrompida pela ferramenta de computador porque ela não conseguiu confirmar a URL da janela. A prévia ficou disponível para revisão manual; os testes automatizados são registrados separadamente.
