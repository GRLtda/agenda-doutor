# Detalhes do paciente

A aba Galeria agora permite upload direto, pastas personalizadas e integração com os anexos dos atendimentos. Contratos, regras de preservação e verificação em [Galeria dos pacientes](galeria-pacientes.md).

## Barra de abas no celular

A barra rola de lado e traz a aba aberta para o centro ao entrar na tela e ao trocar de aba.

## Cabeçalho das abas

Toda aba de Detalhes do paciente começa com o mesmo cabeçalho, o componente
`PatientTabHeader` ([PatientTabHeader.vue](../src/components/pages/pacientes/PatientTabHeader.vue)):
**ícone** (20px, azul) ao lado do **título** (16px, peso 600) e um **subtítulo curto**
(13px, cinza) embaixo, alinhado ao texto do título. Botões da aba entram no slot `actions`,
à direita (no celular quebram para a linha de baixo). O título e o ícone das abas que já
os tinham não mudaram; ganharam só o subtítulo. Subtítulo tem até 70 caracteres e termina
em ponto.

| Aba | Título (ícone) | Subtítulo |
| --- | --- | --- |
| Detalhes | Detalhes do paciente (prancheta) | Dados pessoais, endereço e atendimentos recentes. |
| Anamneses | Anamneses (arquivo) | Fichas respondidas, pendentes e expiradas do paciente. |
| Histórico | Histórico de Atendimentos (relógio) | Atendimentos anteriores deste paciente. |
| Procedimentos | Procedimentos Realizados (estetoscópio) | Procedimentos registrados para o paciente e seus valores. |
| Anotações | Anotações (balão) | Registre e consulte observações sobre o paciente. |
| Orçamentos | Orçamentos (recibo) | Propostas de valores para o paciente e o andamento de cada uma. |
| Planejamento Facial | Planejamento Facial (seringa) | Marque no rosto onde cada procedimento será aplicado. |
| Termos | Termos de Consentimento (assinatura) | Termos enviados ao paciente e se já foram assinados. |
| Galeria | Galeria (pasta) | Fotos, evolução e documentos em um só lugar. |

- Em **Detalhes** e **Anotações** o cabeçalho fica acima das seções/colunas, que mantêm
  seus próprios títulos. Em **Planejamento Facial** ele fica acima do planejador, que
  preenche o restante da altura do cartão.
- **Editar anotação:** o lápis do cartão abre o texto no mesmo editor, com Cancelar e Salvar. O rascunho de uma nota
  nova é guardado e volta ao terminar. O texto é limpo ao mostrar (`sanitizeRecordHtml`) e também na API.
- As Anotações usadas no atendimento (`compact-mode`) **não** mostram o cabeçalho.
- O `PatientTabHeader` **não define margem inferior** (a versão inicial tinha 1,5rem, que
  foi removida do componente). Hoje o conteúdo de cada aba começa colado no cabeçalho;
  se o espaço for desejado, defina-o no componente (um ponto só) em vez de em cada aba.
- Para uma aba nova, use `PatientTabHeader`; não monte título à mão. Rode
  `npm run test:patients` (`tests/patient-tabs-header.spec.js`) e, para ver as abas e a
  galeria no navegador sem login, `npm run dev:abas-paciente-preview`
  (`http://127.0.0.1:5189/`; `?aba=termos` abre outra aba, `?vazio=1` a galeria vazia).

## Tabelas de Anamneses e Termos

As abas **Anamneses** e **Termos** listam os registros em **tabela**, não em cards. As duas
usam o mesmo componente, `PatientRecordsTable`
([PatientRecordsTable.vue](../src/components/pages/pacientes/PatientRecordsTable.vue)), feito sobre o
`AppTableList` (`hide-header`) com o visual das tabelas de modelos
([TemplatesTable.vue](../src/components/pages/configuracoes/TemplatesTable.vue)):

- **Sem seleção em lote.** Nenhuma das abas tem ação em massa, então a tabela **não usa
  `selectable`**: não há coluna de caixas nem barra de seleção. Se uma ação em lote
  surgir um dia, aí sim habilite `selectable` junto com a ação; seleção sem ação não entra.
- **Colunas** por prop `columns` (`key`, `label`, `hideOnMobile`, `skeletonWidth`); o conteúdo de
  cada célula vem do slot `cell-<key>`. A primeira coluna quebra de linha; no celular (até
  768px) as colunas marcadas com `hideOnMobile` somem e a coluna de ações fica fixa à direita.
- **Ações da linha** no menu de três pontos (`AppDropdownActions`), pelo slot `row-actions`
  (`{ item, close }`). A prop `rowHasActions(item)` esconde o menu quando a linha não tem
  ação, e `rowClickable(item)` + evento `row-click` dão o atalho de clicar na linha (a
  mesma ação continua no menu, para teclado).
- **Carregando** mostra linhas de esqueleto (`AppSkeleton`) com `aria-busy`; **vazio** usa
  `AppEmptyState` e o slot `empty-action` (botão de criar/aplicar).
- A **situação** é o selo `PatientStatusBadge`
  ([PatientStatusBadge.vue](../src/components/pages/pacientes/PatientStatusBadge.vue)), com `tone`
  `success` (verde), `warning` (âmbar) ou `neutral` (cinza) e ícone opcional.

| Aba | Colunas | Ações no menu |
| --- | --- | --- |
| Termos (`PatientConsentTermsTab`) | Termo, Enviado em (some no celular), Situação (Pendente/Assinado) | Ver termo; Copiar link (só Pendente com link) |
| Anamneses (`PatientAnamnesesTable`) | Anamnese, Situação (Respondida/Pendente/Expirada), Data (some no celular) | Respondida: Ver respostas, Baixar PDF · Pendente: Copiar link de resposta · Expirada: nenhuma |

- Termos: clicar na linha abre o termo. O recarregar e **Enviar Termo** ficam no cabeçalho.
- Anamneses: respondidas, pendentes e (sob demanda) expiradas ficam em **uma tabela só**. O cabeçalho tem **Aplicar Anamnese** (abre o painel de aplicar) ao lado do recarregar. As
  expiradas ficam escondidas até **Mostrar expiradas (n)**, no cabeçalho, ao lado do botão de
  recarregar. A data aparece curta (dd/mm/aaaa): a respondida mostra só a data, a pendente
  "Vence em …" e a expirada "Expirou em …". Clicar numa linha respondida abre as
  respostas. Sem nenhuma anamnese, o estado vazio traz **Aplicar Anamnese**. A tela
  (`PatientDetailView`) continua dona do modal de respostas, do PDF e do link; a tabela só
  emite `view`, `download-pdf`, `copy-link` e `assign`.
- Teste: `npm run test:patients` (`tests/patient-records-table.spec.js`). Para ver no
  navegador sem login, `npm run dev:abas-paciente-preview` (`?aba=termos` ou `?aba=anamneses`;
  `?vazio=1` lista vazia; `?lento=1` demora a resposta para ver o esqueleto).

Enquanto o paciente é consultado e ainda não há dados, a tela usa `AppSkeleton`
no lugar do texto de carregamento: avatar, nome, contato, ações, navegação de abas
e campos das seções. O skeleton reutiliza o layout final, com navegação lateral em
desktop e abas horizontais/campos empilhados no celular. Os placeholders são
decorativos e o contêiner anuncia o estado de carregamento às tecnologias assistivas.
Ao concluir a consulta, o conteúdo ou o estado de erro existente substitui o skeleton.
Para verificar, limite a velocidade da rede e abra um paciente; repita ao navegar
entre pacientes, em desktop e celular, conferindo sucesso e falha da consulta.

A aba Orçamentos usa `/v2/budgets` (`src/api/budgets.js`). Se a lista não carregar,
a aba mostra o motivo e **Tentar novamente**, em vez de parecer vazia. Falha ao salvar
fica no rodapé do painel (nome recusado volta para o campo); envio, PDF e exclusão
avisam com o motivo devolvido pela API.

Na aba Orçamentos, o menu de ações do celular reutiliza `AppDropdownActions`,
mantendo os bloqueios para importados e para WhatsApp indisponível. Na aba
Galeria, o filtro de tags reutiliza `StyledMultiSelect` e a navegação entre páginas
usa `AppPagination`. Contratos e verificação dessas abas e dos anexos do
atendimento: [Componentes compartilhados](componentes-compartilhados.md).

No celular, a tela de detalhes do paciente usa a rolagem principal do `DefaultLayout`. O cartão da aba ativa e seu conteúdo crescem conforme os dados, sem criar uma segunda área vertical de rolagem. A navegação entre abas continua com rolagem horizontal para manter todas as opções acessíveis.

Na aba Detalhes, as seções aparecem em cartões separados no celular, tanto em leitura quanto em edição. O formulário de edição usa uma coluna, espaçamento uniforme entre campos e ações em um cartão ao final. Textos longos em modo de leitura, como e-mail, quebram dentro do cartão.

Em telas maiores, o cartão mantém a altura e a rolagem próprias já usadas no layout de duas colunas. A alteração não modifica dados, permissões ou ações do paciente.

No celular, os botões do cabeçalho se ajustam à largura disponível sem ultrapassar o cartão. O botão **Editar** muda para a aba **Detalhes** e ativa o formulário mesmo quando outra aba estiver aberta.

Ao abrir a edição a partir de outra aba, a navegação para Detalhes termina antes de ativar o formulário. Quando Detalhes já está aberto, não há navegação redundante. Cada abertura da edição repõe os campos a partir dos dados atuais do paciente, inclusive após cancelar uma edição anterior.

Enquanto o formulário está aberto, o botão do cabeçalho passa a **Cancelar** no mesmo lugar. Ele descarta as alterações locais e volta à visualização dos detalhes; o botão Cancelar no rodapé do formulário oferece a mesma ação.

Para verificar, abra um paciente com dados pessoais extensos em uma largura de celular e role do cabeçalho até o final da aba Detalhes; repita em outras abas e confira a navegação horizontal das abas. Confira os botões em uma largura estreita e clique em **Editar** a partir de outra aba. Repita a sequência **Editar → Cancelar → Editar** e confirme que o formulário reabre. Em desktop, confira a rolagem dentro do cartão.

## Controles do planejador facial

Com zoom acima de 100%, inclusive em tela cheia, o clique esquerdo aplica pontos. Para mover a imagem, segure **Ctrl e arraste**, ou **arraste com o botão do meio do mouse (scroll)**. A orientação aparece abaixo do mapa com zoom. Ctrl ativa o cursor de movimento. A navegação também pode começar sobre pontos existentes, sem reposicioná-los. O limite de deslocamento continua em 180 pixels por eixo. Sem Ctrl, arrastar um ponto continua editando sua posição, respeitando as permissões existentes.

Verificação: em um planejamento editável, selecione um procedimento, entre em tela cheia e aplique pontos com clique comum. Mova com Ctrl e com o botão do meio, inclusive começando sobre um ponto, e confirme que os gestos não aplicam nem editam pontos. Solte Ctrl e aplique outro ponto. Repita fora de tela cheia com zoom e após alternar de janela. Em celular, confira aplicação por toque e legibilidade da orientação.

O sidebar **Novo planejamento facial** abre dentro do contêiner do planejador durante a tela cheia nativa do navegador. Fora dela, abre no `body`. O destino acompanha a entrada e a saída da tela cheia, mantendo o formulário aberto e seu nome digitado. Verifique abrir, cancelar e criar um planejamento em tela cheia; confira também sair com Escape enquanto digita, preservando o formulário e seu conteúdo.

A imagem de fundo do rosto (incluindo o SVG alternativo) não permite seleção nem arraste nativo do navegador. O mapa bloqueia `dragstart`; a navegação permanece restrita a Ctrl + arrastar ou botão do meio com zoom. Verifique arrastar diretamente o rosto com o botão esquerdo comum: não deve aparecer uma cópia arrastável nem deslocar o fundo. Repita em tela cheia e confira os dois gestos de navegação e a edição de pontos.

## Atendimentos excluídos

Excluir um atendimento leva junto o prontuário e os pagamentos, mas nada é apagado de vez.
A aba Histórico mostra "Atendimentos excluídos" para quem tem `atendimentos.delete`, com o
botão Restaurar (`GET /v2/appointments/deleted` e `POST /v2/appointments/:id/restore`).
O motivo de uma restauração recusada aparece no aviso.

## Orçamentos

Enviar por WhatsApp pede `marketing.enviar` além de `orcamentos.edit` (o botão some sem ela).
Excluir um orçamento já importado é permitido, com aviso na confirmação.
