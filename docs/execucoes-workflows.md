# Execuções de workflows

Erros imediatos no envio de WhatsApp, inclusive número não registrado, agora
chegam como `failed` na etapa e na execução; badges, histórico e nó usam o
vermelho existente e o fluxo não continua para a próxima mensagem. O ajuste é
no motor: execuções antigas já concluídas não são reclassificadas. Aceite pelo
provedor é distinto de entrega/leitura e falhas posteriores não são reconciliadas.

## A tela

`/workflows/execucoes` (`WorkflowRunsView.vue`) usa o mesmo desenho da [lista de automações](listagem-workflows.md).

- Topo: Em andamento, Concluídas, Falharam e Paradas (`RUN_GROUPS`, em `src/utils/workflowRuns.js`). Tocar filtra. Os
  números valem para a automação e o período escolhidos.
- Lista por dia da última atividade: hora, paciente, automação, passo atual e situação. Carrega 30 por vez, ao descer.
- Filtrar: período (data de início, com o último dia inteiro), automação e uma situação exata. Escolher uma situação
  exata solta a do topo, e o contrário também.
- Endereço: `definitionId` filtra por automação e `run` já abre uma execução. Automação arquivada continua no histórico.
- Três pontos da execução aberta: ver só desta automação, abrir a automação e parar todas desta automação.

A API filtra uma situação por pedido. `useWorkflowRuns` busca lado a lado as que ficam juntas no topo e junta o
resultado. Só a primeira parte da lista se atualiza sozinha. A execução aberta não é trocada
quando chega outra nem quando ela sai do filtro. A do endereço é buscada pelo código; se não existir, a tela avisa.

## Execução aberta

`WorkflowRunDetails.vue` serve a tela e o painel do atendimento: situação, barra com uma cor por passo, datas, o que
aconteceu em cada passo e, a pedido, o desenho do caminho (`WorkflowRunGraph.vue`, carregado só ao abrir).

**Por que falhou:** a API manda só um texto genérico. `runProblem` diz qual passo falhou. Se foi mensagem, a tela
sugere conferir telefone e conexão e leva ao histórico de envios (`marketing.view`) e à conexão (`marketing.conexao`).

## Atendimento e drawer

AppointmentDetailsModal mostra somente um botão de ícone, junto às setas de navegação do cabeçalho, quando o atendimento carregado possui ao menos uma execução (inclusive terminal). Sem execuções, durante carga ou falha, o ícone fica oculto. O botão usa aria-label/title e aria-expanded; clicar novamente recolhe o secundário, preservando os detalhes selecionados para reabrir. Consulta exclusivamente appointmentId; nunca inclui todo o histórico do paciente. O painel secundário abre à esquerda: 640px, fundo #f3f4f6, mesma altura do principal, sem gap, margem ou padding entre contêineres e sem arredondamento na junção. Conteúdo mantém padding interno. Um único overlay/contexto modal abriga ambos.

O painel do atendimento lista as execuções dele em cartões (`WorkflowRunsTable.vue`, só para esse uso).

SideDrawer (dentro do `StepDrawer`, que repassa `secondary-open`, `secondary-label`, slot `secondary` e evento `close-secondary`) aceita `secondaryOpen`, `secondaryLabel`, `bodyClass`, slot `secondary` e evento `close-secondary`, todos opcionais; mantém os contratos anteriores. A transição horizontal dura 280ms e respeita movimento reduzido. Abaixo de 1100px, apenas o secundário fica visível; principal permanece montado e inerte, preservando formulários. Voltar fecha primeiro os detalhes da execução e depois a lista; Escape segue a mesma ordem. Ao fechar o secundário, o foco volta ao botão de origem. Tab permanece dentro do drawer. O X externo recalcula sua posição pela largura observada do conjunto (ResizeObserver), permanecendo à esquerda do secundário. Fechar por X ou clique no overlay aplica uma única animação de saída ao grupo inteiro, sem animação independente do principal, antes de desmontar ambos.

Selecionar execução substitui a lista no secundário, com “Voltar”. Sem eventos inferidos, IDs visíveis ou payloads técnicos.

## Atualizações e interrupção

Consultas visíveis atualizam a cada cinco segundos; ao ocultar a aba ou desmontar o componente, não iniciam novas consultas. Uma consulta por instância de polling, com invalidação de respostas antigas ao trocar filtros/atendimento/execução. Falha periódica preserva dados e mostra nova tentativa. Navegar da lista para detalhes desmonta o polling da lista; a consulta que determina a disponibilidade do ícone do atendimento continua independente.

“Parar esta execução” pede confirmação no próprio painel: “Os próximos passos não acontecem. O que já foi enviado continua enviado.” Durante o envio o botão fica bloqueado; depois atualiza o detalhe e a listagem e a disponibilidade do ícone. Estado terminal é o retornado pelo servidor, inclusive se a execução concluiu durante a confirmação. Falha aparece no painel, sem toast. Interromper uma execução não desativa o workflow. Pausar, retomar e reexecutar não estão disponíveis.

Permissões e contratos: [Execuções v2](../../api-clinic/docs/WORKFLOW_RUNS.md).

## Verificação

`npm run test:workflows` cobre dias, números, pedidos por situação, endereço, motivo da falha, parada e permissões. Na
prévia, use `&estado=vazio` e `&estado=erro`.

Os nomes dos passos no histórico e no desenho vêm traduzidos do backend; nomes personalizados são preservados.

## Ações por fluxo e confirmação

“Parar todas desta automação” (tela) e “Parar o que está andando” (lista de automações) cancelam todas as execuções
abertas daquela automação, mesmo fora do filtro. Não param as outras automações nem desligam esta. `WorkflowActionDialog`
mostra o alcance, libera a confirmação depois de três segundos, bloqueia repetição e mantém o erro na janela.

## Ver atendimento

A execução aberta oferece Ver atendimento somente se a API retornou um atendimento válido da clínica. Na tela central, WorkflowAppointmentPreview consulta GET /v2/appointments/:id e abre o AppointmentDetailsModal existente sobre os detalhes, preservando a execução ao fechar. Carga/erro/retry usam o comportamento padrão do componente. Editar, reagendar e retorno reutilizam CreateAppointmentModal; não são recriados formulários. Dentro do secundário do próprio atendimento, Ver atendimento recolhe o secundário e retorna ao principal, evitando um modal recursivo. Execuções sem vínculo não exibem o botão.
