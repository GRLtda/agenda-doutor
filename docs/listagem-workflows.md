# Listagem de workflows

`/workflows` (`WorkflowsListView.vue`) segue o padrão de Procedimentos e Anamneses: números por situação no
topo, lista à esquerda e a automação aberta à direita. Na tela, um workflow se chama **automação**.

## Peças

- `SituationOverview`: Ligadas, Rascunhos e Desligadas (`active`, `draft`, `inactive`). Tocar filtra.
- Lista (`PatientSplit`, `PatientSplitRow`): agrupada por situação. Cada linha tem o nome, a frase
  "Quando X, faz Y." e a última vez que rodou. Dois cliques abrem o editor.
- `WorkflowDetail.vue`: chave de ligar, frase, descrição, caminho em passos (`WorkflowPath.vue`) e as cinco
  últimas execuções, que abrem em [Execuções](execucoes-workflows.md).
- `WorkflowFormDrawer.vue`: cria ou muda nome e descrição. O nome é obrigatório. Criar abre o editor.
- `workflowList.css`: estilos que esta lista divide com a de execuções.

## A frase e o caminho

`src/utils/workflowSummary.js` lê o `draftGraph` e escreve o texto; não há texto guardado. Regras:

- É o **rascunho**: mudança salva e ainda não publicada já aparece na frase.
- Mais de três passos: "e segue por mais N passos". Pergunta com saídas marcadas: "depois segue conforme o caso".
- Mais de uma ligação na mesma saída: a API só segue a primeira, na ordem salva. A frase fala só dela; no caminho, as
  outras ficam apagadas com "Não roda: só o primeiro caminho é seguido".
- Começos de eventos diferentes seguem cada um o seu caminho. Dois começos do mesmo evento dividem uma execução só, e
  só o primeiro roda; com procedimentos diferentes, cada um roda no seu.
- Começos que levam ao mesmo lugar são unidos com "ou"; os outros viram uma frase para cada.
- O texto segue o que a API executa: avisar a equipe e pôr etiqueta são pulados (ficam só no caminho, com aviso);
  horário de atendimento e data combinada esperam o prazo, ou 1 dia; "Recomeçar quando acontecer" para a execução, e
  ela só volta ao início se aquilo também for o começo.
- Espera com mais de um campo soma na menor unidade usada: 1 dia e 2 horas são 26 horas. Mês junto de outro campo
  conta 30 dias (`src/utils/workflowWait.js`).
- Ligada e alterada depois de publicada: uma linha avisa que a frase é do rascunho. A API não diz **o que** mudou, então
  mudar o nome ou religar também mostra o aviso.
- Nome de mensagem exige `marketing.view`; sem ele, sai "manda uma mensagem no WhatsApp".
- Passo solto e mensagem não escolhida viram aviso no caminho.

A listagem da API não traz os passos. `useWorkflowGraphs` lê `GET /definitions/:id` de quatro em quatro, a aberta
primeiro, guarda e só relê quando `updatedAt` muda. Se falhar, a linha mostra a descrição e o detalhe oferece nova tentativa.

## Buscar, filtrar e selecionar

A lupa procura em nome, descrição e frase, sem diferenciar acento. Filtrar tem "Da última vez" (como terminou) e
"Começa com" (só os tipos que existem). Tudo é local, sobre a lista completa.

Selecionar marca várias (até 100, limite da API) e mostra a
[barra de seleção](componentes-compartilhados.md#apptableselectionbar) com Ligar, Desligar e Excluir. Só fica marcado
o que está à vista; depois da ação, continua marcado o que falhou.

## Ligar, desligar, parar e excluir

Tudo passa pelo `WorkflowActionDialog`. A chave mostra a posição nova enquanto a janela está aberta e volta se a
pessoa desistir. Ligar sem versão publicada publica o rascunho; ligar uma desligada usa a versão já publicada.
Desligar pergunta se o que está andando continua ou para. Excluir arquiva e para o que está andando.
Contrato: [ciclo de vida v2](../../api-clinic/docs/WORKFLOW_LIFECYCLE.md).

Permissões: `workflows.view` vê tudo; `workflows.edit` mostra chave, três pontos, Selecionar, Modelos prontos e Nova
automação.

## Modelos prontos

Abre o [catálogo](catalogo-workflows.md): escolhe um modelo e uma mensagem, cria um rascunho e abre o editor.

## Celular

A automação aberta ocupa a tela, com "Todas as automações" para voltar. Botões do topo ficam só com o ícone.

## Verificação

`npm run test:workflows` cobre frase, caminho, seleção, chave, permissões e leitura dos passos. Na prévia
(`tests/system-preview/workflows.js`), `&estado=vazio`, `erro` e `passos` mostram os outros estados.

Relacionados: [Editor](editor-workflows.md), [Execuções](execucoes-workflows.md),
[Layout](regras-layout.md), [Componentes](componentes-compartilhados.md).
