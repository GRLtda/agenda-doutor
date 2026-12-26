# Atendimento em andamento

Tela do médico durante a consulta: `InProgressAppointmentView`, aberta pela rota
`atendimentos/:appointmentId/patient/:patientId` (nome `atendimento-em-andamento`).
Desenho aprovado no Claude Design (páginas atendimento, erros e checkout).
API: [Contrato do atendimento](../../api-clinic/docs/ATENDIMENTO_CONTRATO.md)
e [Agendamentos](../../api-clinic/docs/APPOINTMENT_UPDATES.md).

## Abertura do atendimento

Como o atendimento fica em uma camada fixa, a própria tela reserva os recuos
seguros da janela, incluindo o topo acima de Finalizar, as laterais em paisagem
e a área inferior. O menu móvel e o painel do cronômetro também respeitam os
recuos. Verificar no Safari e no aplicativo instalado, em retrato e paisagem,
abrindo o menu, o cronômetro e a tela de finalização sem confirmar a consulta.
Conferir novamente após minimizar e restaurar.

A tela consulta uma vez `GET /v2/appointments/:id/attendance` e recebe agendamento,
paciente, prontuário (ou null), anamneses ativas, catálogo de procedimentos e
`summary` (última consulta realizada, totais de consultas e faltas, até 5 notas
com as fixadas primeiro). O paciente da URL deve corresponder ao paciente retornado;
se não corresponder, a tela mostra o erro `ATTENDANCE_PATIENT_MISMATCH` (gerado no
app) e só oferece voltar. Os stores são preenchidos a partir dessa resposta.

Iniciar continua sendo uma escrita separada na rota auditada `PATCH /v2/appointments/:id`
(`status: 'Iniciado'`), só quando ainda não iniciado nem realizado. A API grava
`startedAt` na primeira vez e devolve no corpo; o cronômetro conta a partir dele
(não zera ao recarregar a página nem ao minimizar). Ao finalizar, a API grava
`finishedAt`; atendimentos realizados mostram “Finalizado às HH:MM · N min” no lugar
do cronômetro. Atendimentos antigos sem `startedAt` contam a partir da abertura.

### Atendimento marcado para outro dia

Iniciar um atendimento marcado para um dia futuro pede confirmação (`EarlyStartDialog`, `useEarlyStart`): mostra o
paciente, o dia marcado e avisa que o horário na agenda não muda. Vale no quadro de Atendimentos, no detalhe do
agendamento e ao abrir o atendimento pelo endereço; “Voltar” não inicia nada. Mais tarde no mesmo dia não pergunta.

## Quadro de Atendimentos

O quadro é feito de peças que o [Funil](funil.md) também usa. Mudou uma, confira as duas telas:

| Peça | Papel |
|---|---|
| `BoardColumn.vue` | Coluna: ícone na cor, nome, `count`, carregando, `empty` (texto da coluna vazia) e destaque de destino. A tela dá a altura e o `data-kanban-status` |
| `BoardCard.vue` | Cartão: `lead` em destaque na cor, `hint`, `name`, detalhe (espaço padrão) e ações (`footer`; botão só com ícone leva a classe `is-icon`). Com `ghost-at`, é a cópia que segue o mouse. A tela dá o `data-id` |
| `BoardViewSwitch.vue` | Os dois ícones quadro/lista; `size` `md` ou `sm`, conforme os botões ao lado |
| `useBoardDrag.js` | Arrastar com o mouse: `allowed`, `columnOf` e `drop(item, coluna, de)`; `wasDragging()` evita abrir o cartão ao soltar |

Ao mudar de situação, o cartão voa até a coluna nova ([useCardFlight](../src/composables/useCardFlight.js)):

- **Confirmar:** o botão vira a situação nova, na cor dela, com o check desenhado; o cartão levanta, atravessa e pousa no horário certo. O número da coluna dá um pulo.
- **Cancelar:** a API responde primeiro; a janela fecha e então o cartão vai, com um X vermelho.
- **Arrastar:** sai de onde a pessoa soltou, sem o aviso no botão.
- **Erro na API:** o cartão volta voando para a coluna de antes e o aviso aparece.

Quem voa é uma cópia no `body`; o cartão de verdade guarda o lugar, invisível, até ela chegar. A coluna rola para mostrar o lugar novo, a página não. No celular o cartão passa por trás da barra de vidro. Com `prefers-reduced-motion` só troca de coluna. Teste: `tests/card-flight.spec.js` (`npm run test:attendance`).

## Layout

Mesmo padrão do `DefaultLayout`: sidebar e topbar brancas e contínuas; a borda e o
raio de 16px ficam no container do conteúdo (`.att-content`, fundo `#fafbfc`).

- **Sidebar** no estilo da sidebar padrão (240px, recolhe para 72px junto com a
  preferência `layoutStore.isSidebarCollapsed`). No topo, no lugar do nome da
  clínica, o card da paciente: avatar, nome (abre o perfil em nova aba), idade e
  retorno; uma divisória e os dados do agendamento (dia e horário, tipo, início
  real). Recolhida, fica só o avatar. Depois, numa lista única sem rótulos de seção:
  Visão geral, Prontuário, Procedimentos, Planejamento facial, Termos e Fotos e
  anexos. No rodapé, dois botões (`AppButton`): **Minimizar atendimento** (acima) e
  **Sair do atendimento** (abaixo, fecha a sessão e volta para `/atendimentos`). Item ativo com fundo `#eef2ff`,
  texto azul e barra de 3px como `::before` do item (a mesma da sidebar principal,
  [Componentes](Design%20System/componentes.md#sidebar)).
- **Topbar**: o tempo do atendimento (cronômetro com anel de progresso sobre a
  duração agendada, âmbar nos últimos 5 minutos, vermelho além do previsto), o
  estado do salvamento e Finalizar (verde). Em realizados, “Finalizado” e Reabrir.
- **Painel do relógio**: tocar no cronômetro abre, logo abaixo dele, os detalhes:
  paciente, tempo grande com “Faltam X min dos Y agendados” e barra, Agendado,
  Início, estado do prontuário (com “Tentar salvar de novo” se falhou),
  “Minimizar atendimento” e “Ver perfil”. Abre com recorte de cima para baixo e o
  conteúdo em cascata (420ms); fecha ao tocar fora, no relógio ou com Esc. Aberto, a
  camada escura cobre a tela inteira, inclusive a barra do topo (só o relógio e o
  painel ficam acima), para a barra não parecer um bloco branco solto. Ao fechar, a
  barra continua abaixo da camada escura até ela terminar de sumir (280ms,
  `isTopbarDimmed` em `InProgressAppointmentView.vue`); assim ela clareia junto com o
  resto da tela, sem “acender” em branco de uma vez (na web e no celular).
- **Minimizar atendimento**: botão no rodapé da sidebar, acima de “Sair do atendimento”
  (não há mais botão flutuante ao lado da Lia). Veja [Minimizar o atendimento](#minimizar-o-atendimento).
- **Tablet** (até 1024px): a sidebar vira gaveta (botão de menu na topbar, fecha
  com Esc, no X ou tocando fora) e as colunas da visão geral empilham.
- **Celular** (até 768px): a topbar fica com menu, relógio e Finalizar. O botão
  de minimizar fica no painel do relógio e no rodapé do menu, junto de “Sair do atendimento”. A barra do editor rola na horizontal com degradê
  na borda. Nos painéis, os botões do rodapé ficam numa linha: Adicionar
  procedimento (total em cima, Cancelar e “Adicionar”), Aplicar termo (Cancelar e a
  ação; depois “Outro termo” e “Voltar ao atendimento”) e Checkout (Voltar só com
  ícone, “Retorno” e Continuar/Finalizar ocupando o resto). O rodapé respeita a
  área segura do iPhone.

- **Prontuário vazio:** mostra "Escreva aqui as anotações do atendimento." É só CSS: não entra no texto salvo.

Prontuário, Procedimentos, Planejamento facial e Termos mantêm o conteúdo de antes;
só ganharam a nova casca. As abas “Exames”, “Prescrições” e “Documentos”, que nunca
eram alcançáveis pelo menu, foram removidas.

O planejamento facial usa `/v2/facial-plannings` (API: `docs/PLANEJAMENTO_FACIAL_V2.md`).
Uma falha no salvamento automático mostra o motivo num aviso.

## Visão geral

`AttendanceOverview` mostra tudo sem rolagem em telas a partir de 1280px (1440×900
foi a referência). Abaixo disso as colunas empilham e a página rola.

- Faixa do paciente: sexo, idade e nascimento, telefone, e-mail, CPF, paciente desde
  (`createdAt`), consultas realizadas, faltas e Ver perfil. Convênio não aparece.
- Observação do atendimento (`appointment.notes`), quando existir.
- Notas do paciente, no mesmo cartão do histórico do paciente (`PatientNoteCard`, só
  leitura, até 4 linhas): autor, data, texto em markdown e a etiqueta FIXADO nas fixadas.
  A API devolve o autor (`author.name`/`nickname`) em cada nota do resumo. “Ver todas” (ou
  “Adicionar nota”, quando não há nenhuma) abre a gaveta com `PatientNotesTab`, onde dá
  para ver todas, adicionar, fixar e excluir; ao fechar,
  a visão geral usa as notas que a gaveta já buscou, sem nova chamada.
- Última consulta realizada: data, tipo, duração real (`finishedAt - startedAt`) e
  prevista, procedimentos, trecho do prontuário e até 4 fotos.
- Esta consulta: prontuário, procedimentos, fotos e anamneses, com atalho para cada.
- Anamneses pendentes e respondidas, com aplicar, responder e ver respostas. Todas as
  ações da tela são `AppButton` (Ver perfil, Ver todas, Aplicar, Responder, Ver respostas,
  Escrever/Adicionar/Ver), sem botões escritos à mão nem contorno ao passar o mouse.

## Minimizar o atendimento

O atendimento não vive na rota: `AttendanceHost` (montado no `DefaultLayout`)
renderiza a tela numa camada fixa enquanto a sessão (`useAttendanceSessionStore`)
estiver aberta. A rota (`AttendanceRouteView`) só sincroniza a URL com a sessão:

| Ação | O que acontece |
| --- | --- |
| Entrar na rota | `beforeEnter` abre a sessão e guarda a tela de origem (`returnRoute`). |
| Minimizar | A sessão minimiza e o app volta para a tela de origem (ou `/atendimentos`). |
| Sair da rota por qualquer link ou pelo voltar do navegador | Minimiza (não fecha). |
| Voltar ao atendimento (widget) | Restaura e volta para a rota; o ícone de prontuário abre direto nessa aba. |
| Sair do atendimento / finalizar | Fecha a sessão e vai para `/atendimentos`. |
| Sair da área logada | `DefaultLayout` fecha a sessão. |

Minimizado, a tela continua montada (editor, salvamento automático, cronômetro e
gavetas abertas seguem vivos), fica `inert`, invisível e sem eventos. Abrir outro
atendimento troca a sessão; antes de desmontar, a tela envia o que faltava salvar
(o rascunho local cobre falhas).

Widget (`AttendanceMiniWidget`): paciente, tipo e horário, cronômetro, barra do tempo
agendado, estado do salvamento (“Em atendimento”, “Prontuário não salvo” ou “Sem
internet”), Voltar ao atendimento e abrir prontuário. Arraste para qualquer canto;
ao soltar, encaixa no mais próximo (FLIP só com `transform`). As setas do teclado
no puxador também trocam o canto. O canto fica salvo em
`localStorage['attendance-widget-corner']`. Nos cantos direitos inferiores, o
widget fica acima do botão da Lia.

Compacto: depois de 8s sem o mouse ou o foco no widget (4s depois de sair dele), o
cartão vira uma pílula com a inicial da paciente num anel de progresso do tempo
agendado (azul, âmbar nos 5 min finais, vermelho além do previsto), primeiro nome,
estado e cronômetro, e um botão redondo de voltar ao atendimento. Passar o mouse
abre o cartão e, com o mouse em cima, ele não compacta; clicar fora dele compacta na
hora. A troca anima só o tamanho e o raio do cartão (Web Animations, 300ms), preso
ao canto, com o conteúdo novo entrando em fade, sem pulo. No toque, tocar na pílula abre; no teclado, Enter ou espaço na pílula
abrem e as setas trocam o canto. A pílula também é arrastável. Com o prontuário não
salvo, o widget não compacta (e abre se estiver compacto), para o aviso ficar à
vista. Ao compactar ou abrir, a camada recalcula o destino para voltar a partir do
tamanho atual.

Animações: ao minimizar, a camada vai exatamente para o retângulo do widget no
canto escolhido (`translate3d` + `scale(x, y)` medidos com `getRect()` do widget,
460ms ease-in-out) e some no fim, quando o widget aparece no mesmo lugar. Ao voltar,
a tela cresce a partir do widget (420ms, `cubic-bezier(0.16, 1, 0.3, 1)`). Trocar o
canto ou redimensionar a janela minimizado recalcula o destino. `will-change` só
durante a animação. A barra do widget usa `scaleX`. Com `prefers-reduced-motion`,
tudo vira fade de 150ms e o
pulso do “Em atendimento” para.

Minimizar e voltar não refazem o `/me` no guard do router quando o usuário já está
carregado. A tela do atendimento é carregada sob demanda (chunk próprio).

## Salvamento do prontuário

Salvamento automático 1,5s depois da última tecla, em fila (nunca dois salvamentos
ao mesmo tempo, o que evitava prontuários duplicados no primeiro salvamento).
Cada alteração também vai para `localStorage['attendance-draft:<appointmentId>']`
(300ms), apagado quando o servidor confirma.

| Estado | Topbar | Aviso no conteúdo | Repetição |
| --- | --- | --- | --- |
| Salvando | “Salvando…” | | |
| Salvo | “Salvo às HH:MM” | | |
| Sem internet | “Salvo neste aparelho” | Amarelo: pode continuar escrevendo | Ao voltar a conexão (`online`) |
| Falha temporária (5xx, timeout) | “Não salvo · tentar de novo” | Vermelho, com o horário da falha e “Tentar salvar agora” | 5s, 10s, 20s, depois a cada 30s |
| Recusado (4xx, `RECORD_LOCKED`...) | Igual | Vermelho com a mensagem da API | Não repete sozinho |

Ao abrir, se houver rascunho local mais novo que o prontuário do servidor, ele volta
para o editor, aparece o aviso azul “Recuperamos o texto…” e o envio começa. Finalizar
salva antes; se o salvamento falhar, o checkout não abre e a tela vai para o
prontuário com o aviso. Fechar a aba com alterações não salvas pede confirmação.

## Contrato de erros

`src/utils/attendanceErrors.js` traduz a API (`{ code, message, action }`) em avisos
com título, motivo e próximo passo:

- `describeAttendanceLoadError`: abertura. `back` (não encontrado, id inválido,
  paciente diferente) só oferece voltar; offline e `ATTENDANCE_LOAD_FAILED` (503)
  oferecem tentar de novo e dizem que nada foi alterado.
- `describeRecordSaveError`: estado do salvamento (tabela acima).
- `describeCheckoutError`: finalização. Sem conexão ou 5xx garantem que nada foi
  cobrado e que o formulário continua preenchido.

Os stores `records` (`createRecord`/`updateRecord`) e `patients.checkout` devolvem
`cause` com o erro original para essa classificação.

## Checkout

`CheckoutModal` segue a página Checkout do desenho (artefato “Atendimento do médico —
Redesenho”) e é a referência do padrão [Sidebar com etapas](sidebar-etapas.md). Abre num
`StepDrawer size="wide"` (680px); cabeçalho, barras e rodapé vêm do componente e só o conteúdo
das etapas é da tela:

- Cabeçalho: “Finalizar atendimento”, paciente · data às hora e Total à direita (slot `aside`).
  O botão de fechar é o círculo de fora na web e o X de dentro só no celular. Abaixo, três etapas
  em barras de 4px (verde concluída, azul atual) com
  resumo vivo: “N procedimentos”, “R$ X recebido”, “R$ X em A receber” ou “Quitado”.
- **Sem valor a cobrar** há uma etapa só: resumo, retorno recomendado e Finalizar.
- Resumo: itens com preço original riscado e desconto, métricas (Desconto, Custo
  estimado, Lucro estimado) e “Ajustar custos deste atendimento” recolhível.
- Recebimento: chave “Receber agora”, cartões Total recebido / Falta receber, novo
  pagamento com forma em chips, valor grande, parcelas no cartão (Crédito), atalhos
  “Receber …” e “Metade …” e “Adicionar pagamento”. Depois de adicionar, o valor já
  vem com o que falta. A lista mostra “Recebido às HH:MM” (só exibição).
- Saldo pendente: cartão “Saldo em A receber”, forma prevista e vencimento, chave
  “Parcelar saldo pendente” com a lista “1/3 · vence dd/mm/aaaa” e o resumo final.
  Também tem **Retorno recomendado** (7 a 365 dias). Ele é salvo depois de finalizar, aparece no detalhe do
  agendamento, e **Agendar retorno** já abre no dia sugerido, com o tipo Retorno.
- Orçamento importado: os pagamentos já vêm com as formas e os valores combinados.
- Rodapé: Voltar (ou Cancelar na etapa 1) na ponta esquerda, **Agendar retorno** centralizado
  (botão do meio, “Retorno” com ícone no celular) e Continuar ou Finalizar (azul) na ponta direita.

Finalizar não fica desabilitado sem explicação: ao clicar com algo
faltando, o motivo aparece no campo (vencimento, forma prevista, parcelas) ou abaixo
dos pagamentos (soma acima do total, pagamento sem valor), indo para a etapa certa.
Falha ao finalizar chega pela prop `submitError` e aparece acima dos botões como
“**Não foi possível finalizar.** <causa>”; o botão vira “Tentar finalizar de novo”.
Não há toast de erro.

## Aplicar termo

`AssignConsentTermModal` segue a página “Aplicar termo” do desenho. Abre num
`StepDrawer size="lg"` a partir da aba Termos (atendimento e ficha da paciente), com o
cabeçalho e o rodapé do [padrão de sidebar](sidebar-etapas.md) (Cancelar à esquerda, ação final à direita, erro na faixa do rodapé), o conteúdo
na largura inteira do painel e só `AppButton` nas ações: **Novo modelo**, Criar modelo, Tentar
de novo, Conectar WhatsApp, Abrir termo em tela cheia, Copiar, Cancelar, Aplicar e Voltar ao
atendimento. Os cartões de modelo e de forma de assinatura continuam sendo opções de rádio.

- Modelo do termo: busca e lista em rádio. Vêm primeiro os **Sugeridos** (modelos
  ligados a um procedimento do atendimento, em Configurações › Termos › “Procedimentos
  que pedem este termo”), depois os não assinados e por fim os **Já assinados**. O
  primeiro sugerido vem marcado. “Pré-visualizar” busca o texto já preenchido com os
  dados da paciente só quando é aberto. Sem modelos, aparece o estado vazio com
  “Criar modelo”.
- Como a paciente vai assinar, nesta ordem: **WhatsApp** (desligado, com o motivo e
  “Conectar WhatsApp”, quando a clínica não está conectada ou a paciente não tem
  telefone), **Neste aparelho** e **Só o link**. **WhatsApp é o padrão** e vem marcado
  quando está disponível; sem WhatsApp, vem “Neste aparelho”. Se a pessoa escolher outro
  canal, a escolha é respeitada e não é trocada sozinha (só cai para “Neste aparelho”
  se o WhatsApp ficar indisponível). A validade é fixa em 30 dias; não há escolha.
- Depois de aplicar: a **mesma celebração da anamnese anexada** (cabeçalho com degradê
  animado pelo `StepDrawer success`, check Lottie e “Tudo pronto” do `StepSuccess`; ver
  [Celebração de conclusão](sidebar-etapas.md#celebração-de-conclusão)), o link no
  `StepLinkCard` (campo somente leitura e Copiar, que vira “Copiado”), “Válido até”, QR code (gerado na API) e a linha
  do tempo Link criado › Aberto › Assinado, atualizada a cada 4s até 30s de intervalo,
  parando quando assina. Em “Neste aparelho”, “Abrir termo em tela cheia” abre
  `ConsentSignOverlay`: a página pública `/termo/:token` num iframe em tela cheia. Ao
  assinar, a página avisa por `postMessage` (mesma origem, só o iframe, só o token
  certo) e a tela volta ao atendimento em 2,5s.
- Erros (`describeConsentApplyError`): modelo removido aparece na lista, problema de
  canal aparece sob os canais e falha de servidor ou conexão aparece no rodapé como
  “**Não foi possível gerar o link.** <causa>”, com “Tentar de novo”. Sem toast.

## Adicionar procedimento

`AddProcedureModal` segue a página “Adicionar procedimento” do desenho, num
`StepDrawer size="wide"` ([Sidebar com etapas](sidebar-etapas.md): barras de etapa, Cancelar/Voltar
à esquerda, Continuar/Adicionar à direita), em três etapas:

1. **Procedimento**: busca, chips de categoria (o campo Categoria do cadastro de
   procedimentos) e lista de opções com “Já neste atendimento”. Escolher só marca a opção;
   Próximo sem escolha mostra “Escolha o procedimento para continuar.”.
2. **Quantidade e valor**: botões − e + (1 em unidades, 0,1 em mL), campo de quantidade,
   atalhos, desconto em % ou R$ com o equivalente ao lado e o resumo do valor. Logo abaixo,
   na mesma etapa, o **consumo de estoque** (só dentro de um atendimento): os lotes sugeridos
   pela API (vencem antes, primeiro), com aviso de vencimento próximo. “Trocar lote” lista os
   outros lotes e pede o motivo (pelo menos 5 letras), que fica no histórico do estoque. Falta
   de produto mostra o alerta com “Abrir estoque”. Com algo pendente (quantidade ou desconto
   inválidos, estoque ainda carregando, sem verificar ou faltando, motivo da troca), Continuar
   não avança e mostra o motivo.
3. **Resumo**: procedimento, quantidade, valor unitário, subtotal, desconto, valor final e os
   lotes que serão baixados. O botão final é “Adicionar ao atendimento”.

A quantidade dos itens de kit é a do cadastro. Campos e botões usam `FormInput`,
`AppSearchInput` e `AppButton`.

O prontuário usa a API v2 (`/v2/records`, `src/api/records.js`).

O envio é uma única chamada (`POST /v2/records/procedures`) com um `clientRequestId`
gerado ao abrir o painel: a API baixa o estoque e grava o procedimento juntos, e
desfaz a baixa se a gravação falhar. Repetir depois de perder a conexão não duplica.
Falhas (`describeProcedureAddError`) aparecem na faixa do rodapé do `StepDrawer`, acima dos botões, como
“**Não foi possível adicionar.** <causa>” (o botão vira “Tentar de novo”); conflito de saldo recarrega os lotes.

## Aba Procedimentos

`AttendanceProceduresTab` segue a página “Procedimentos e Termos” do desenho. As
regras de exibição ficam em `src/utils/attendanceTabs.js` (sem Vue).

- A tela usa a largura inteira da área, sem coluna centralizada com margem nas laterais
  (como a aba Termos).
- Cabeçalho com “N neste atendimento · total”, **Importar orçamento** e
  **Adicionar procedimento**.
- Quatro resumos: total, descontos (vermelho, % do valor cheio), custo e lucro
  estimados (verde, margem). Custo e lucro vêm de `totalCostCents` e
  `grossProfitCents` gravados ao adicionar.
- Tabela: procedimento (categoria e hora), quantidade, estoque (“N itens
  baixados”), valor unitário com o desconto, total com o valor cheio riscado.
  Clicar abre a linha com a barra azul: lotes baixados (lote, validade,
  quantidade; vencem antes, primeiro), custo, lucro e quem adicionou. Os lotes vêm
  de `GET /v2/records/:recordId/procedures/details`, recarregado quando a lista
  muda; se falhar, a linha continua com a contagem do prontuário.
- Remover pede confirmação na própria linha, sem janela do navegador: “Remover X?
  Os itens baixados (...) voltam para o estoque.” A API devolve os lotes e
  responde `stockReturn`; se algum item não voltar, o aviso manda ajustar no
  estoque. Falha mantém a confirmação com o motivo e “Tentar de novo”
  (`describeProcedureRemoveError`); se o item já tinha saído, ele some da lista.
- Vazia: cartão tracejado com os dois botões e, se a paciente tiver orçamento
  aprovado, o aviso azul “Orçamento aprovado em dd/mm com N procedimentos (R$)”
  com **Importar**, que abre o painel com esse orçamento marcado.
- Todos os botões da aba são `AppButton` (`outline`, `primary`, `dangerous`). O painel
  **Importar orçamento** (`ImportBudgetModal`) é um `StepDrawer` de etapa única
  ([Sidebar de etapa única](sidebar-etapas.md#sidebar-de-etapa-única)): título sem ícone,
  lista de orçamentos, Cancelar e **Importar orçamento** no rodapé. Falha ao listar aparece
  na lista e falha ao importar na faixa do rodapé (“Não foi possível importar.”), com o
  motivo que a API devolver (atendimento já finalizado, orçamento de outro paciente etc.),
  sem toast. Vencido pede confirmação e rejeitado não é importado ([Orçamentos](orcamentos.md)).
- Celular (≤ 768 px): resumos em 2 colunas, cartões com valor, etiquetas
  (quantidade, estoque, desconto) e seta; aberto mostra os lotes, o lucro e
  **Remover**. Total num cartão no fim.

## Aba Termos

`AttendanceConsentTermsTab`, mesma página do desenho.

- Subtítulo “X de N assinados · Y aguardando a paciente” e **Aplicar termo**. A tela usa a
  largura inteira da área (sem coluna centralizada com margem nas laterais) e todas as ações
  são `AppButton`.
- Aviso de sugeridos (`buildTermSuggestion`, a partir de
  `GET /patients/:id/consent-terms/options`): verde quando todos os modelos
  sugeridos pelos procedimentos já têm termo válido; azul com **Aplicar** (abre
  o painel com o modelo marcado) quando falta algum. Termo com link vencido não
  conta como aplicado.
- Tabela: termo com etiqueta de estado (Assinado, Aberto, falta assinar,
  Aguardando, Link expirado), como assina (Neste aparelho, WhatsApp, Só o
  link), andamento Criado › Aberto › Assinado com horários, validade e ações.
  Pendente: **Copiar link** e **Assinar aqui** (abre a assinatura neste aparelho).
  Assinado: **Ver assinado** e baixar o PDF. Expirado: **Gerar novo link**
  (`POST .../renew-link`, 30 dias; o link antigo deixa de valer).
- O estado é recalculado a cada minuto, para um link que vence com a aba aberta.
- Abaixo de 960 px vira cartões com a etiqueta à direita e botões em 2 colunas.

## Fotos e anexos

Cabeçalho com título, contagem (deste atendimento, da galeria, limite de 40) e um
único botão **Adicionar foto** do outro lado da linha, que abre o menu: Enviar do
computador, Escolher da galeria e Criar montagem. Enquanto envia, o botão mostra
“Enviando…”/“Comprimindo…”; no limite, “Limite atingido”. Filtro por origem (Todas,
Deste atendimento, Da galeria) ao lado da busca e das tags. A grade agrupa por dia
(“Hoje · data”). No modo de seleção, duas fotos podem ser comparadas lado a lado
(antes à esquerda, pela data). Em atendimento realizado, seleção serve para baixar
e comparar; desvincular e montar ficam ocultos. Falha de envio mostra aviso com
Reenviar.

## Testes

`npm run test:attendance` (sessão, rota que minimiza, widget, contrato de erros,
aplicar termo, adicionar procedimento e as abas Procedimentos e Termos) e
`npm run test:uploads` (fotos). Na API: `npm run test:attendance`.

Conferir manualmente em 1440×900 e no celular: visão geral sem rolagem; minimizar a
partir de cada aba, navegar e voltar pelo widget (texto do prontuário intacto);
arrastar o widget para os 4 cantos; voltar do navegador minimiza; finalizar fecha;
rede desligada durante a escrita (aviso amarelo, volta sozinho); 500 no salvamento
(aviso vermelho, tentativas); recarregar com rascunho pendente; 503 na abertura;
checkout com falha de rede; aplicar termo neste aparelho até assinar e voltar;
adicionar procedimento com lote trocado e sem estoque; remover procedimento e
conferir o saldo do lote; gerar novo link de termo expirado; `prefers-reduced-motion`.

### Tela do atendimento não abre no desenvolvimento

O `AttendanceHost` carrega `InProgressAppointmentView` sob demanda. Se o console mostrar
`Unhandled error during execution of async component loader` e a tela não abrir, o cache de
dependências do Vite está desatualizado (uma dependência usada só nessa tela foi descoberta
tarde e o cache foi recriado). Pare o servidor, rode `npm run dev -- --force` e recarregue a
página com Ctrl+Shift+R. As dependências usadas só nessa tela (`@tiptap/extension-bubble-menu`,
`html-to-image`) ficam em `optimizeDeps.include` de `vite.config.ts`; ao adicionar uma
biblioteca nova que só uma tela sob demanda importa, inclua-a ali também.

## Imagens e anexos sem fotos

Quando não há anexos, Imagens e montagem usa `AppEmptyState` com a ilustração vetorial em `src/assets/illustrations/attachments-empty.svg`, exibida por `AttachmentsEmptyIllustration`: pasta e cartões de fotografia sobrepostos, composição centralizada e margens generosas em `viewBox="0 0 240 180"`. O SVG é decorativo, responsivo e usa as variáveis CSS `--empty-paper`, `--empty-backdrop`, `--empty-layer`, `--empty-shadow` e `--empty-accent`, com padrões branco e azuis suaves da marca. A profundidade usa camadas e transparências, sem contornos escuros.

O título informa ausência de imagens. Em edição, o texto orienta adicionar fotos ou criar montagem pelo botão Adicionar foto do cabeçalho. Em somente leitura, descreve a ausência sem sugerir escrita. O vazio não aparece durante envio/compressão, quando já existem anexos ou quando filtros não encontram resultados entre anexos existentes.

Verifique atendimento sem prontuário, prontuário sem anexos, somente leitura, envio/compressão e retorno após excluir a última foto. Confira desktop e celular, variáveis de tema, primeira foto salva e filtros sem resultados.

O conjunto de ilustração, título e texto fica centralizado horizontal e verticalmente no espaço restante da aba. Em edição, o botão Adicionar foto permanece no cabeçalho; em somente leitura, a grade vazia não ocupa espaço. O SVG é importado como conteúdo estático local (`?raw`), preservando a herança das variáveis CSS do tema; nunca injete SVG vindo de usuários nesse componente. Verifique o alinhamento em atendimento realizado e editável, desktop e celular.

## Upload de imagens

O container inteiro de **Imagens e Anexos** aceita imagens arrastadas do
computador. Ao soltar, inicia o envio diretamente, com descrição e tags vazias.
O destaque de arraste informa onde soltar. Enviar do computador (menu Adicionar foto)
continua abrindo a preparação com descrição e tags antes do envio; montagens
usam o mesmo fluxo de upload com seu marcador `isMontage`.

Somente imagens são aceitas. O lote não pode exceder o limite de 40 anexos
do atendimento: arquivos incompatíveis ou excesso de quantidade mostram erro
no próprio container, limpo na próxima seleção/soltura. Somente leitura,
envio em andamento e editores abertos impedem um novo upload por arraste.
Fotos HEIC/HEIF de até 10 MB e 54 MP seguem o fluxo da [galeria](galeria-pacientes.md), com original preservado e visualização WebP.
Imagens PNG, JPG e WebP maiores que 10 MB passam pela compressão existente; se continuarem
maiores que 10 MB, o arquivo não é enviado. O backend mantém a validação final
de formato, autorização, quantidade e armazenamento; as rotas não mudaram.

O envio usa o [toast de upload compartilhado](componentes-compartilhados.md#contratos-de-reutilização),
na mesma pilha das notificações. Exibe o nome do arquivo, a posição no lote
e o percentual calculado por `onUploadProgress` do Axios, encaminhado pelo
store `uploadAttachmentImage` nas opções. O callback não integra o FormData.
Compressão ou envio sem tamanho conhecido mostram espera indeterminada.
Após transmitir os bytes, informa “Salvando arquivo…” e limita o progresso
a 99% até a resposta do servidor. O lote é sequencial; a barra considera a
posição e a fração transmitida do arquivo atual, com peso igual por arquivo.
Sucesso só aparece após persistência: o progresso sai e uma notificação nativa
mostra título “Imagem anexada” (ou “Imagens anexadas”) e subtítulo de confirmação,
com fechamento automático em quatro segundos, pausado durante interação/aba oculta.
O envio mantém título curto, nome do arquivo como subtítulo e largura padrão
mesmo para nomes curtos. Moldura, empilhamento e animações seguem o Sonner.
Em falha parcial, informa quantas imagens foram salvas, quantas falharam e a
última causa. Exceções encerram a notificação e liberam o container. Fechar
a notificação não cancela o upload. Não há cancelamento nem retentativa automática.

Execute `npm run test:uploads`. A suíte verifica arraste direto, progresso,
espera pela persistência, bloqueios, validação local, falha parcial, exceção,
preparação pelo input, toast compartilhado e encaminhamento do callback.
Para verificar visualmente em desktop e celular, envie por seleção, arraste e
montagem; use rede lenta, desconecte durante envio, teste limite, arquivo inválido
e atendimento somente leitura. Gere outra notificação enquanto o envio ocorre
e confira o empilhamento, fechamento, nomes longos e ausência de overflow.

## Execuções no detalhe do agendamento

O AppointmentDetailsModal possui painel secundário à esquerda, acoplado e deslizante, para execuções ligadas exatamente ao atendimento. Consulte [Execuções de workflows](execucoes-workflows.md).
