# Componentes compartilhados e verificação das telas

Este documento descreve a consolidação de menus, seletores, filtros, paginação
e campos de horários. As regras gerais continuam em [Regras de layout](regras-layout.md).
As fundações de bordas, cores, fontes e skeleton ficam no
[Design System](<Design System/README.md>).

## Contratos de reutilização

- `AppTextarea`: textarea do Design System que cresce sozinho (até `maxRows`), com
  `error` no próprio campo e modo `bare`. Contrato em
  [Formulários → AppTextarea](<Design System/formularios.md#apptextarea>).

- Chat do WhatsApp: componentes em `src/features/chat/components` (`ChatConversationList`,
  `ChatConversation`, `ChatMessage`, `ChatComposer`, `ChatContactPanel`, `ChatWidget` e
  laterais). Lista e conversa servem à tela cheia e, com `compact`, ao balão flutuante.
  Ver [Chat do WhatsApp](chat-whatsapp.md#componentes).

- A [Central de Ajuda e tutoriais](tutoriais.md) compõe `TutorialLibrary`,
  `TutorialModuleCard` e `TutorialVideoPlayer` em `features/tutorials`.
  O player recebe `video` (descritor nativo `{ provider: 'native', lessonId }`
  ou ID/link YouTube opcional) e `title`; resolve acesso temporário pela API e
  só carrega mídia após clique, com skeleton e retry. Reutilizar essa camada
  para aulas, sem espalhar iframes ou catálogos duplicados pelas telas.

- `VerificationCodeInput`: código numérico de seis casas, composto por `FormInput`.
  Usa `v-model` de string, colagem/autofill, avanço e navegação por teclado, com
  `label`, `name`, `error`, `required` e `disabled`. Compartilhado entre login e
  Perfil → Segurança. Visual e acessibilidade em [Formulários](<Design System/formularios.md#código-de-verificação-verificationcodeinput>).

- `ApiAvailabilityBanner`: props `visible`, `loading` e `canRetry`; evento
  `retry`. Aviso único fixo no topo, teleportado para `body` acima dos modais,
  sem expiração durante indisponibilidade. Reutilizado globalmente em `App.vue`.
  Preservação de sessão, critérios de falha, recuperação e testes estão em
  [Autenticação e indisponibilidade](autenticacao.md).

- `FeatureBalloon` (balão azul de novidade) e `NewTag` (tag "Novo"): não use direto para anunciar uma função;
  adicione um item no catálogo descrito em [Avisos de novas funcionalidades](avisos-funcionalidades.md).
  Abas do `OptionsModalShell` e do menu de [Configurações](configuracoes.md) aceitam `isNew` para mostrar a tag.

- `FormAlert` é o aviso dentro de formulário (props `variant`
  `error|info|success|warning`, `title`, `icon`, `borderless` (sem contorno, usado na aba Segurança); slots padrão e `action`).
  `StatusPill` é o selo de status em pílula (`tone` `success|warning|danger|neutral`, `icon` opcional;
  ponto colorido por padrão). A aba Segurança do perfil usa `SecurityOverview` (resumo com escudo e
  medidor de proteções), `SecurityCard` (cartão: ícone, título + selo, descrição, ações e corpo) e
  `SecurityRow` (linha de chave/dispositivo), `SecurityActionBlock` (ação sensível com lista de riscos) e `StepUpPanel` (pedido de código/senha/chave, modelos inline e `embedded`) em `src/components/profile/`; ver [Aba Segurança](security-modal.md#aba-segurança-do-perfil). Sidebar com etapas
  continua sendo `StepDrawer`.

- `AppToaster` mantém uma única pilha Sonner no topo, ao centro (embaixo cobria os botões de ação), com
  até quatro notificações visíveis. `useToast().upload({ title, description,
  progress })` usa um toast nativo Sonner de carregamento na mesma pilha,
  com `AppUploadToast` apenas como conteúdo: título curto com peso 500,
  subtítulo com peso 400, nome do arquivo, barra e percentual. A moldura,
  largura responsiva e animações são do Sonner. No carregamento, a nuvem
  tem 20px, usa `--azul-principal` e fica no topo, alinhada ao título.
  As notificações finais preservam seus ícones nativos. Novas notificações se sobrepõem
  conforme o empilhamento padrão, sem criar um container flutuante separado.
  Retorna `{ id, update, success, error, dismiss }`. `update({ progress,
  description, title })` atualiza o estado sem criar outro toast; `progress:
  null` mostra espera indeterminada. `success(titulo, descricao)` e
  `error(titulo, descricao)` dispensam o progresso e criam uma notificação
  nativa final com título e descrição, que expira em quatro segundos. Uma
  instância nova reinicia o temporizador e a altura medida, evitando altura
  antiga ao passar o mouse. O timer nativo pausa durante interação/aba oculta.
  A largura segue `--width` do Sonner mesmo para nomes curtos. Durante envio,
  o tipo `loading` pausa a duração finita; não se usa `duration: Infinity`
  seguida de troca de duração. Fechar apenas oculta a notificação:
  não cancela o envio nem recria o toast ao concluir. Conteúdo é texto escapado,
  e a barra expõe semântica de progresso e respeita movimento reduzido.
  Primeiro uso: [Upload no atendimento](atendimento.md#upload-de-imagens).
  Testes: `npm run test:uploads` (API compartilhada, componente, anexos, store
  e expiração real com Sonner montado e relógio simulado após upload longo).
  Prévia visual isolada: com `npm run dev`, abra
  `/tests/fixtures/uploads-preview.html`. Usa dados fictícios, sem enviar arquivos,
  e permite conferir nomes longos, largura estreita e empilhamento com outro toast.

- `CopyContact`: props `value`, `label` e `message`, conteúdo pelo slot padrão.
  Copia via Clipboard API somente acima de 768px e mostra feedback em popover
  Reka UI teleportado por 1,8s. Não propaga o clique à linha; erro permanece no
  popover. Cancela o timer ao desmontar e não mostra feedback de sucesso antes
  da confirmação de cópia. Primeiro uso: [Pacientes](listagem-pacientes.md).
  Usa o visual do tooltip de `FormInput`: fundo branco, borda cinza, raio de 6px,
  sombra e seta. O conteúdo é um `div` nativo via `as-child`, preservando CSS
  scoped após Teleport. Cursor padrão permanece sobre o contato.

- `AppointmentDetailsModal`: aceita `loading` e `error` opcionais; durante a
  carga, `event` pode ser nulo. O mesmo StepDrawer mostra skeleton no corpo,
  mantendo o título/fechamento e ocultando ações até existir o evento completo.
  Erro exibe nova tentativa via evento `retry`. Padrões antigos sem essas props
  mantêm o comportamento. Primeiro uso: [Pacientes](listagem-pacientes.md).

- `Checkbox` (`components/ui/checkbox`): contorno cinza de 1,5px, tamanho 18px,
  preenchimento com `--azul-principal` animado em 180ms, ícone branco e traço
  para seleção parcial. Mantém contratos do Reka UI e foco visível por teclado;
  respeita `prefers-reduced-motion` e estado desabilitado.
  A caixa tem alinhamento flex e indicador absoluto: montar/desmontar o ícone
  não altera a linha de base nem a altura do cabeçalho da tabela.

- `AppTableList`: seleção opcional com `selectable`, `items`, `itemKey` (padrão
  `_id`) e `v-model:selectedKeys`. O slot padrão recebe `isSelected(item)`,
  `selectRow(item, checked)`, `selectAll(checked)`, `allSelected`, `someSelected`
  e `selectable`. O consumidor renderiza os seletores e impede propagação do
  clique. Selecionar todos afeta apenas `items`; a seleção não chama API.
  Para ações em lote, preencha o slot `#selection-actions` (itens do menu "Ações",
  recebe `{ selectedKeys, clear, close }`) e/ou `#selection-buttons` (botões
  soltos): a [barra de seleção](#apptableselectionbar) aparece sozinha quando há
  linhas marcadas e, por padrão, **flutua sobre a tela**, centralizada no rodapé da janela
  (não fica presa à tabela). Props da barra: `selection-position` (`floating` padrão,
  `top`, `bottom`, `inline`), `selection-item-singular`/`selection-item-plural`
  (texto da contagem), `selection-actions-label`, `show-selection-count` e
  `show-selection-clear`. A ação em lote é sempre decidida pela tela; o componente
  não chama API. Desabilitado por padrão, preserva os consumidores
  existentes. Exemplo: [Modelos em tabela](termos-e-anamneses.md#modelos-em-tabela).

- `SideDrawer`: aceita `teleportTo` (seletor ou elemento DOM), com padrão `body`.
  Em tela cheia nativa, o consumidor pode passar o elemento em fullscreen para
  manter o drawer visível. O destino é reativo e preserva o estado do formulário.
  O planejador facial usa esse contrato no formulário de novo planejamento;
  confira abertura, fechamento e saída de fullscreen com o formulário aberto.
  Nenhuma tela usa o `SideDrawer` direto: todas as sidebars usam o `StepDrawer`
  (com uma ou mais etapas), que o contém. O `StepDrawer` repassa `teleportTo` e o painel
  secundário.

- `StepDrawer` e `StepDrawerAction`: padrão único de sidebar com etapas (cabeçalho
  sem ícone, barras de etapa, X de fechar só no celular, rodapé com Voltar e
  Continuar nas pontas e até 2 botões no meio). Props `title`, `subtitle`, `steps`,
  `v-model:step`, `first-step`, `finish-label`, `loading`, `error`, `before-next`;
  slots `aside` e `footer-middle`. Contrato, uso, telas e teste:
  [Sidebar com etapas](sidebar-etapas.md). Modelo visual:
  [modelo-sidebar-etapas.html](Design%20System/modelo-sidebar-etapas.html).

- `PatientPanel`: bloco com título e cartão branco (`title`, `hint`, `flush`; botões no slot `actions`).
  `PatientSplit`: lista (slot `list`) de um lado e item aberto (slot padrão) do outro; em espaço estreito abre um por vez.
  Props `is-open` e `back` (texto do voltar), evento `back`, método `toTop()`. `PatientSplitRow`: linha dessa lista
  (`title`, `detail`, `dot`, `is-current`; selo no slot). Exemplo completo: `PatientBudgetsTab`.
  Uso: [Detalhes do paciente](detalhes-paciente.md#estrutura).

- `PatientSearch`: lupa que abre a busca no lugar e recolhe vazia (`v-model`, `title`, `label`, `placeholder`). A tecla `/`
  abre e Esc limpa. Por dentro é o `AppSearchInput`. Usado em Pacientes e na galeria do paciente.

- `AnimatedIcon`: ícone Hugeicons que se mexe quando o mouse entra no botão em volta ou no toque (`name`, `size`, `click-only`;
  método `play()`). Ver [Tipografia e ícones](<Design System/tipografia-e-icones.md#ícones>).

- `AppChoice`: poucas opções à vista, num toque, no lugar de um select (`v-model`, `label`, `options` `{ value, label }`, `required`,
  `error`; com `clearable`, tocar de novo desmarca).

- `AppPeriodMonth`: um mês para escolher do primeiro ao último dia (`v-model` com `[Date, Date]`; só emite com os dois dias). Uso interno
  do `AppPeriodCalendar` e de filtros com menu próprio, como o da galeria. Período solto na tela continua no `AppDateRangePicker`.

- `CopyLinkButton`: copia um link e mostra **Copiado!** por 2 segundos (`link`, `size`). Se falhar, avisa em toast.

- `StepSuccess` e `StepLinkCard`: tela de sucesso dos StepDrawers (check Lottie, “Tudo pronto”,
  título e texto; cartão com o link somente leitura e Copiar). Usados com `StepDrawer success`.
  Contrato: [Celebração de conclusão](sidebar-etapas.md#celebração-de-conclusão).

- `PatientStatusBadge`: selo de situação de anamneses e termos do paciente (`tone` `success`, `warning` ou `neutral`; texto no slot).

- `AppDateRangePicker`: padrão de Financeiro → A receber reutilizado em todas
  as seleções de intervalo. `modelValue` é `[Date, Date]` ou `null`; emite
  `update:modelValue` somente para um intervalo completo, inclusive um único dia
  selecionado como início e fim. O botão mostra calendário e `dd/MM/aaaa até
  dd/MM/aaaa`, com `Início`/`Fim` quando vazio. Calendário em português, sem hora,
  dois meses, aplicação automática e painel teleportado para `body`; no celular,
  os meses ficam empilhados. Props: `label`, `disabled`, `error` e `clearable`
  (padrão `false`). Quando habilitada, a ação **Limpar período** emite `null`.
  Erros são exibidos junto ao campo e associados ao botão para acessibilidade.
  O componente não acessa API nem converte as datas em parâmetros de consulta.

- <a id="patientnotecard"></a>`PatientNoteCard` (`components/pages/pacientes`): cartão de anotação do
  paciente no atendimento: nas anotações (`PatientNotesTab`) e na visão geral (`AttendanceOverview`). A ficha usa `PatientNotes`. Props: `note` (`_id`, `content` em markdown, `isPinned`, `createdAt`,
  `author` com `name`/`nickname`), `readonly` (esconde fixar, editar e excluir) e `maxLines` (limita as
  linhas do texto; 0 mostra tudo). Eventos: `toggle-pin` (recebe a nota), `edit` (recebe a nota) e `delete` (recebe o id).

- <a id="apptableselectionbar"></a>`AppTableSelectionBar`: barra "N modelos selecionados · Limpar
  seleção" com botões soltos (`#buttons`) e o menu "Ações ▾" (`#actions`, itens
  `.dropdown-item`; use `.delete` na exclusão). Props: `count`, `item-singular`,
  `item-plural`, `position` (`floating` padrão, `top`, `bottom`, `inline`), `show-count`,
  `show-clear`, `actions-label`, `menu-width`, `feminine` ("automações selecionadas"), `short-count` (no celular, "2 selecionadas" e X de 40px); evento `clear`. No modo `floating` a
  cápsula é teletransportada para o `<body>` (`position: fixed`, centro do rodapé da janela,
  `z-index: 6500`: acima dos modais de configurações e do perfil, abaixo de gavetas, menus e
  confirmações), então `overflow`/`transform` da tabela, de modais ou de gavetas não a prendem.
  O `AppTableList` já a usa; use-a sozinha só para posicioná-la fora da tabela (`position="inline"`).
  Primeiro uso: tabelas de modelos de [termos e anamneses](termos-e-anamneses.md#modelos-em-tabela).

- `AppConfirmDialog`: confirmação de ação destrutiva (`v-model`, `title`,
  `description`, `confirm-label`, `cancel-label`, `variant`, `loading`; evento
  `confirm`). Escape, clique fora e Cancelar fecham, exceto durante `loading`. O slot padrão recebe uma
  escolha que muda o efeito do botão, como "também as próximas".

- `AppTextarea`: texto longo com o visual do `FormInput`, que cresce até 240px (`v-model`, `label`, `placeholder`, `rows`,
  `maxlength`, `disabled`, `error`).

- `SituationOverview`: total, barra colorida e um cartão por situação, que filtra a lista. O slot `value` troca a contagem por
  outro formato, como dinheiro em Contas a receber e a pagar.

- `ReceiptPicker` (`components/financeiro`): escolhe e confere o comprovante, PDF ou imagem de até 10 MB (`label`, `loading`;
  evento `select` com o arquivo). Quem envia é a tela.

- `AppDropdownActions`: botão de ações, apenas um menu aberto entre suas instâncias,
  fechamento por clique externo ou Escape, com retorno de foco no Escape. O painel
  usa Teleport para `body`, acompanha rolagem e redimensionamento e abre acima
  quando falta espaço abaixo. Aceita `disabled`, `menuWidth` (padrão `180px`) e `label`: com texto, o gatilho
  vira o botão "Ações ▾" (usado na barra de seleção). A animação é `ds-menu` e a
  rolagem, `.ds-scroll` (sem setas), como nos selects. `label-variant` escolhe o visual do
  gatilho com texto: `outline` (padrão) ou `primary` (gradiente azul, usado na barra de seleção).
  O slot recebe `close`; cada ação deve chamá-lo explicitamente, inclusive links
  e handlers com `.stop`. As classes dos itens são `dropdown-item`, `delete`
  (ou `delete-item`), `success` e `primary`. As telas mantêm suas condições de
  visibilidade, permissões, confirmações e handlers de negócio.
  No financeiro, a exclusão permanece visível e confirma o estorno automático;
  veja [Contas a receber e a pagar](financeiro-contas.md).
- `AppSearchInput`: campo de busca único do sistema (ícone, limpar, `v-model`,
  `@enter`). Substitui as buscas escritas à mão em listas, filtros, modais e
  drawers; migrados Pacientes, Workflows, Produtos, galeria do
  paciente, Anexos do atendimento, Anamneses, Termos, Modelos de mensagem,
  Financeiro (contas e rankings), Central de ajuda e os modais de procedimento
  e termo. Visual na classe `.ds-control`: veja
  [Controles](Design%20System/controles.md).
- `StyledSelect`: seleção simples por `v-model`, com opções `{ value, label,
  image?, icon? }`. Usa o valor exato da opção, incluindo string vazia e zero.
  Suporta imagens, iniciais de fallback, estado de erro e direção do painel.
  O botão expõe combobox/listbox; setas percorrem opções, Enter ou espaço
  selecionam, Escape e Tab fecham. `SearchableSelect` continua específico para
  busca; `StyledMultiSelect` continua específico para múltiplos valores.
  `dropdownMinWidth` opcional (número em pixels, padrão 0) amplia o menu sem alterar
  o campo. Largura e posição ficam limitadas à janela com margem de 8 px.
  `MessageTemplateSelect` usa 400 px e rodapé com ação centralizada/contornada
  “Criar novo modelo”, seguindo o cadastro de paciente no novo agendamento.
- `StyledMultiSelect`: opções `{ value, label }` e `v-model` com array de valores.
  O filtro de tags dos anexos do atendimento usa esse componente,
  com busca, seleção múltipla, remoção individual e limpeza pelo ícone X.
  Os itens também alternam por Enter ou espaço; Escape fecha o painel.
  A filtragem existente nas telas permanece local aos arquivos carregados:
  selecionar tags corresponde a qualquer uma das tags selecionadas.
- `AppPagination`: `currentPage`, `totalPages`, `totalItems`, `limit` e evento
  `page-change`. Os consumidores adaptam `pages` ou `totalPages` sem alterar a API.
  O campo Número da página permite salto direto em desktop/celular, via Enter
  ou saída do campo, sem botão Ir. Aceita dígitos, limita a 1 até `totalPages`
  e restaura a página atual quando vazio;
  acompanha mudanças de `currentPage` e não emite ao confirmar a página atual.
  Rodapé branco com borda superior, resumo de resultados, botões contornados de
  primeira/anterior/próxima/última página e página ativa azul. No desktop, mostra
  números com reticências e campo de salto; no celular, mantém o campo de salto
  entre as setas. O resumo fica acima. Botões têm
  rótulos acessíveis, foco visível e limites desabilitados; a página atual usa
  `aria-current`. Clicar na página atual não emite nova consulta. Não há seletor
  de quantidade por página: `limit` continua controlado pelo consumidor.
- `WorkingHoursFields`: recebe `v-model` com os dias e emite uma nova lista ao
  alterar `isOpen`, `startTime` ou `endTime`. Usa `Switch` e `StyledSelect`;
  horários mantêm o formato `HH:mm` e opções de 30 em 30 minutos. Onboarding
  e Configurações compartilham campos e o cálculo de `utils/workingHours.js`.
  O total soma minutos dos dias abertos e ignora intervalos iguais ou invertidos;
  não interpreta intervalos como turnos que atravessam a meia-noite. Por exemplo,
  `09:30–10:00` equivale a `0,5h`. Salvamento permanece nos componentes de tela,
  com os mesmos contratos e apenas os dias abertos enviados.

O seletor local de horários foi removido após migrar seus dois consumidores.
No calendário, o seletor compartilhado adapta os IDs para valores de opções,
mas continua emitindo o profissional completo ou `null` para todos.
No editor de workflows, todos os selects usam `StyledSelect`; o evento de
alteração de preset continua aplicando a configuração da condição selecionada.
Os IDs usados como valores internos não aparecem como rótulos.

### AppDateField

Campo de **um dia só**. A pessoa digita `dd/mm/aaaa` (com ou sem barra) ou escolhe no mês: menu no computador, folha de baixo no celular.

```vue
<AppDateField v-model="dueDate" label="Vencimento" :error="errors.dueDate" />
```

- `v-model` é texto `aaaa-mm-dd`, igual ao `<input type="date">` que ele substitui. Vazio, incompleto ou data que não existe sai `''`:
  quem usa decide se o campo é obrigatório. Uma data com hora (`2027-01-05T00:00:00Z`) também é lida, pelo dia escrito nela.
- Outras propriedades: `required` (só o asterisco), `disabled`, `min` (primeiro dia aceito; os de antes ficam apagados, e digitar um deles avisa, mas quem usa ainda confere) e `aria-label` quando não há rótulo à vista.
- Data que não existe avisa ao sair do campo, sem apagar o que foi digitado. Passar pelo campo sem escrever não emite nada.
- Para um intervalo, use `AppDateRangePicker compact`. Para dia **e** horário livre, [AppointmentWhen](calendario.md#escolher-dia-e-horario).

Hoje: Finalizar (vencimento), orçamento ("Vale até" e vencimento de cada forma), Resolver conflitos, conta e baixa do Financeiro e validade do lote.
Testes: `tests/step-drawer-agenda-fixes.spec.js`.

### ChoiceList

Lista de escolha única com busca, para pessoa ou modelo no lugar de um dropdown. Vai dentro de `PatientPanel flush`.
Recebe `options` (`value`, `label`, `detail`, `disabled`), `label`, `placeholder`, `empty`, `error`, `loading` e `failure` (com
**Tentar de novo**, evento `retry`). A busca aparece a partir de `searchFrom` opções (6) e ignora acento; com `remote`, quem usa filtra
pelo evento `search`. `clearable` deixa desmarcar. Espaços: `before`, `after`, `waiting` e `footer`. Altura: `--choice-height`.

### SummaryRows

Rótulo e valor alinhados, para conferir antes de confirmar. Recebe `rows` (`key`, `label`, `value`), esconde o que está vazio e
aceita um espaço com o nome de cada `key`.

### MoneyLines

Conta linha a linha, valor à direita. Recebe `rows` (`key`, `label`, `value`); `isLess` mostra o desconto com sinal e `isTotal`
destaca o fim. Quem usa já manda o valor escrito, respeitando "Ver valores".

### SwitchRow

Nome, explicação curta e chave; a linha toda responde ao toque.

### ChipChoice

Escolha única entre poucas opções curtas (forma de pagamento, tipo de cobrança, motivo). Recebe `options` (`value`, `label`,
`disabled`, `title`), `label`, `modelValue` e `disabled`. Tocar de novo na escolhida também avisa, para reaplicar um modelo.
Lista longa ou de pessoas: `ChoiceList`.

### MoneyField

Valor em reais com nome, dica (`hint`) e erro (`error`) ligados ao campo. `v-model` é número em reais.

### RowTool

Botão só com ícone para a linha de uma lista (editar, apagar), com 40px de toque. Recebe `icon` e `label`; `label` é o nome lido em
voz alta.

## Checklist de verificação manual

Repetir em desktop e celular. Testar carregamento, vazio e falha de consulta nas
listagens; usar dados descartáveis para ações de edição, exclusão e confirmação.

| Tela / acesso | Conferir |
| --- | --- |
| Pacientes (`/pacientes`) | Grupos, busca e filtro; a lista cresce ao descer; um clique mostra o cartão (gaveta no celular) e dois abrem a ficha; agendar, ver horário e excluir com confirmação. |
| Procedimentos (`/procedimentos`) | [Catálogo](procedimentos.md): categorias que filtram, busca, procedimento aberto ao lado (tela inteira no celular), Editar e Excluir com confirmação. A sidebar de criação/edição usa o `StepDrawer` ([Sidebar com etapas](sidebar-etapas.md)): Cancelar/Voltar à esquerda e Continuar/ação final à direita. Conferir as etapas em desktop e celular. |
| Estoque → Produtos (`/estoque/produtos`) | Menu Editar/Excluir no produto aberto ([Estoque](estoque.md)). |
| Workflows (`/workflows`) | [Lista e automação aberta](listagem-workflows.md): números que filtram, frase por automação, chave de ligar com confirmação, seleção em lote e caminho em passos; dois cliques abrem o editor. |
| Editor de workflow (`/workflows/:id`) | [Editor flutuante](editor-workflows.md): clique/arraste de etapas, conexões, edição isolada, proteções de saída e publicação. Conferir prazo/unidade, presets e seletores; salvar/reabrir para validar. |
| Configurações → Membros da Equipe | [Equipe e convites](equipe.md): foto/inicial, convites embaixo da equipe, Copiar link, Cancelar convite, Alterar cargo e Demitir com confirmação; menu ausente para proprietário e para quem não gerencia a equipe. |
| Atendimentos (`/atendimentos`) | Na lista: Confirmar/Atender/Detalhes conforme status; bloqueio enquanto atualização está pendente. |
| Paciente → Orçamentos (`/pacientes/:id/orcamentos`) | Lista e orçamento aberto; aprovou/não fechou, PDF, editar, enviar e excluir; importado sem editar nem excluir; aviso com o WhatsApp desconectado. |
| Calendário (`/calendario`) | Todos os profissionais, profissional com foto e sem foto; atualização dos atendimentos filtrados. |
| Paciente → Galeria (`/pacientes/:id/galeria`) | Abrir pasta, buscar, Filtrar (tags, quando e tipo), selecionar, comparar duas fotos e navegar páginas. |
| Atendimento em andamento → Anexos | Buscar/selecionar/limpar tags; seleção de arquivos e ações existentes continuam disponíveis. |
| Resumo → Anamneses pendentes | Quando a listagem estiver disponível: paginação, primeira e última página. O componente não possui rota própria atualmente. |
| Configurações → Horário de funcionamento | Dias abertos/fechados, horários, total semanal, salvar e aviso ao sair sem salvar. Conferir `09:30–10:00 = 0,5h`. |
| Cadastro/onboarding → Horário de Funcionamento | Mesmos campos e cálculo; salvar e avançar. |
| Financeiro → A receber / A pagar (`/financeiro/receber`, `/financeiro/pagar`) | Regressão do menu compartilhado: baixa, edição e cancelamento conforme condições existentes, desktop e celular. |

Nos menus, conferir clique externo, Escape, alternância entre linhas, rolagem e
opções próximas da borda inferior da tela. Nos selects, conferir também teclado.

## Períodos: telas e comportamento

Todas as telas abaixo usam `AppDateRangePicker`, incluindo a tela que originou
o padrão. Escolher apenas a primeira data não altera o filtro aplicado.

| Tela | Aplicação do período |
| --- | --- |
| Financeiro → A receber e A pagar | Mantém `dueStart`/`dueEnd`, filtros na URL e recarregamento automático. Limpar tira os filtros e mantém o período. |
| Financeiro → Caixa | Mantém `startDate`/`endDate` e filtros da URL. |
| Financeiro → Resumo | Atualiza resumo, gráficos e rankings com o intervalo completo. |
| Atendimentos | Usa `compact` (texto curto e calendário de um mês); preserva filtros da URL e recarrega a listagem. O período ocupa a largura do componente, sem espaço reservado adicional antes do seletor Kanban/Lista; ambos os botões exibem seus ícones. Verificar o espaçamento e a troca de visualização em desktop e celular. |
| Estoque → Movimentações | Dentro do filtro (`GalleryFilter`). Manda `dataInicio`/`dataFim` do primeiro ao último minuto no fuso de quem usa e recarrega. |
| Calendário → Criar/editar bloqueio | Um campo Período do bloqueio substitui as datas separadas. Horas de início/fim e Dia inteiro permanecem; erro de datas fica no período e erro de intervalo/horário no campo correspondente. Editar limpa o erro associado. |

Datas únicas (nascimento, vencimento, pagamento, validade) e a navegação da agenda
por dia/semana/mês continuam usando seus controles próprios. O dashboard
financeiro legado e a listagem de anamneses pendentes não têm rota ativa própria.

Verificar cada tela em desktop e celular: intervalo dentro do mês e entre meses,
mesmo dia como início/fim, seleção incompleta, reabertura, fechamento externo e
limpeza onde disponível. Nas telas com filtros na URL, recarregar a página para
confirmar que o intervalo foi preservado. Em bloqueios, conferir criação/edição,
Dia inteiro e horário final anterior ao inicial. A revisão visual isolada do
componente cobriu seleção completa, seleção incompleta e limpeza, com dados
simulados; os fluxos autenticados devem ser conferidos com dados de teste.

## Validação automatizada e limites

- `node --test tests/workingHours.test.js`: regressão de minutos, dias fechados,
  intervalos invertidos e opções de horário.
- `npm run build`: checagem TypeScript/Vue e compilação de produção.
- Revisão visual isolada dos componentes compartilhados em `1280×800` e
  `390×844`, com dados simulados, sem acesso autenticado nem escrita na API.
  Essa revisão não substitui o checklist das telas com dados reais.

## Ilustrações nos estados vazios

`AppEmptyState` aceita o slot `illustration` para substituir o ícone circular por um SVG contextual. O `icon` é opcional; consumidores existentes continuam com o mesmo visual. Título e texto permanecem obrigatórios. O estado vazio de anexos do atendimento usa esse slot; veja [Imagens e anexos sem fotos](atendimento.md#imagens-e-anexos-sem-fotos).

Regras visuais, arquivos SVG, posicionamento, comportamento e fila de adoção: [Estados vazios das telas](estados-vazios.md).

O slot footer de StyledSelect fica fixo no rodapé da lista rolável (sticky),
com fundo branco. O catálogo usa essa ação para Criar novo modelo de WhatsApp;
ver [catálogo](catalogo-workflows.md).

MessageTemplateSelect reutiliza StyledSelect, decora opções com ícones e padroniza
o rodapé fixo Criar novo modelo, inclusive com opções vazias. Preserva v-model,
labels/erros/required/placeholder e encaminha a marketing-modelos?novo=1. O evento
create permite ao catálogo fechar seu painel. Usado nos campos de mensagem de
workflows e Marketing → Mensagens; não cria templates automaticamente.
WorkflowLoading usa AppSkeleton e estado acessível para o carregamento do canvas.

## SideDrawer com painel secundário

Usado pelo `StepDrawer` (props `secondary-open`/`secondary-label`, slot `secondary`). Props secondaryOpen/secondaryLabel, slot secondary e evento close-secondary compõem dois painéis contíguos em um overlay. bodyClass permite aplicar o fundo de uma tela ao corpo sem alterar outros consumidores. ResizeObserver reposiciona o X externo; o fechamento pelo overlay anima o grupo inteiro. Contrato, responsividade e foco: [Execuções](execucoes-workflows.md).

WorkflowActionDialog reutiliza BottomSheet para confirmar ações de workflow, escolher o modo de inativação e aguardar três segundos antes de cancelamentos. Contrato: [Execuções](execucoes-workflows.md).


- `StyledSelect` oferece `overlay` para o acionador transparente sobre vídeo, mantendo a lista clara padrão; aceita `aria-label` para nomear o controle sem rótulo visível e emite `update:open` ao abrir ou fechar e posiciona a lista dentro do elemento em tela cheia quando usado nele, mantendo as opções acessíveis no player.

## Funções e aliases compartilhados

- **Aviso (toast):** importe `useToast` de `@/lib/toast`. O pacote `vue-toastification` foi removido.
- **Datas e valores:** `src/utils/format.js` (`formatDate`, `formatTime`, `formatDateTime`, `formatCurrency`). Só crie função
  local para formato especial, como mês por extenso.
- **Baixar arquivo:** `src/utils/saveFile.js`. `saveResponse(response, fallback)` baixa um pedido feito com `responseType: 'blob'`, com o nome
  que a API deu (`serverFileName`) ou o `fallback`. Não monte o link de download à mão.
- **Marca:** `BRAND_MARK` de `src/utils/brand.js` aponta para `public/logo_brand.svg`, a única cópia no CRM.

## Um nome para cada coisa

| Assunto | Nome na tela |
| --- | --- |
| Tela inicial | Resumo |
| Marcação | Agendamento antes; Atendimento durante e depois. Para o paciente, consulta |
| Pessoas da clínica | Membro da equipe |
| Quem atende | Profissional. "Médico" só no cargo e nas vagas do plano |
| Planos | Essencial, Equipe, Clínica e Enterprise Plus |
- **Celular (até 768px):** `MobileTabBar` (barra de vidro com as telas principais e o "+") e `LiquidGlass` (o vidro). Não crie outra barra embaixo nem repita o botão de criar na tela; ver [Celular](barra-celular.md).
