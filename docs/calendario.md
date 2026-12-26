# Calendário

## Como a tela é montada

`src/views/pages/calendario.vue` busca os dados, aplica filtros e abre as janelas. As peças ficam em
`src/components/pages/calendario/` e só recebem dados prontos:

| Peça | O que mostra |
| --- | --- |
| `CalendarJump` | Título com o período; tocar nele abre um mês para pular para um dia. |
| `CalendarMini` | O mês pequeno do título e do painel, com a semana aberta marcada. |
| `CalendarFilters` | Total com a barra colorida, situações e profissionais. |
| `CalendarGrid` | Dia e semana. Cada coluna é um dia ou, na visão de dia, um profissional. |
| `CalendarQuickCard` | Cartão rápido do atendimento clicado: horário, profissional, próximo passo e "Ver detalhes". |
| `CalendarMonth` | Mês: total, barra colorida e dois nomes por dia. |
| `CalendarWeekStrip` | Semana no celular; um toque troca o dia. |

A grade é própria: não usamos mais `vue-cal`. As contas (horas visíveis, trechos fechados, horários lado a lado, lugar vago)
estão em `src/utils/calendarLayout.js`. As cores vêm de `src/utils/appointmentStatus.js`, as mesmas de Atendimentos e Resumo.

## Regras da grade

- **Horas visíveis:** o expediente da clínica em horas cheias, esticado se houver atendimento fora dele. Clínica que atende fora
  do horário, ou sem horário cadastrado, vê as 24 horas. Abre perto da hora atual ou do primeiro atendimento.
- **Lugar vago:** o clique abre o agendamento com dia, hora (de 15 em 15 min) e, se a coluna for de um profissional, ele
  preenchido. Passar o mouse não mostra nada. Não vale para horário fechado, passado ou sem `atendimentos.create`.
- **Dia por profissional:** no computador, sem filtro, com mais de um profissional e com acesso a mais que a própria agenda.
- **Bloqueios:** na semana sem filtro aparece só o que vale para todos; no dia, cada um na coluna do profissional. A cor é vermelha e
  listrada, com o nome numa etiqueta cheia; o cancelado também é vermelho, mas liso. Bloquear fica
  na setinha do botão "Novo agendamento"; no celular, dentro do "+". Criar e editar exigem
  `agenda.bloqueios_manage`.
- **Cancelado** aparece em vermelho (faixa, contorno e fundo), sem riscar o nome, e não entra na contagem do dia (igual ao Resumo). No mês, não aparece.
- **Coluna estreita:** com dois no mesmo horário fica só a hora de início; nome e horário completos ficam na dica do mouse.
- Remarcar é pelo detalhe do agendamento: não há arrastar para remarcar.

O dia usa a semana inteira já carregada, então trocar de dia não espera a internet. Mudar de período mostra o skeleton. Criar ou
alterar um agendamento recarrega a agenda uma vez só.

## Painel, filtros e cartão rápido

- A partir de 1280px o mês pequeno e os filtros ficam num painel à direita, nas três visões. Ele abre e fecha, e a escolha fica
  guardada no navegador. Abaixo disso, no botão "Filtros". No celular, na gaveta.
- No painel, o mês pequeno fica parado; se faltar altura, só o cartão dos filtros rola, por dentro.
- As setas ficam antes da data. "Hoje" só aparece ao lado dela quando o período aberto não tem o dia de hoje.
- Tudo anda junto: as setas do mês pequeno (painel e título) levam a grade para o mês, e a grade leva o mês pequeno. O conteúdo
  desliza para o lado em que se foi.
- No computador, clicar num atendimento abre o cartão rápido; no celular, direto o detalhe. O cartão só oferece Iniciar no dia do
  atendimento: antes disso é preciso confirmar, e essa pergunta fica no detalhe.
- O cartão mostra, nesta ordem, o horário em destaque, o nome e o profissional. Quem está em atendimento agora tem
  um ponto roxo pulsando no canto. O cartão não escreve a situação: a cor mostra, e o nome dela aparece na dica e no cartão rápido. O profissional vai embaixo do
  horário a partir de 60 min (na visão de dia, de 45).

## Celular

Até 768px começa no dia e não há visão de semana: no lugar dela há a faixa de dias no topo, com o
dia escolhido sempre no meio (ao abrir, hoje). Arrastar a faixa devagar anda pelos dias; um gesto rápido, ou as setas, pula 7 dias; arrastar a grade troca o dia ou o mês. No mês, os nomes viram etiquetas
coloridas no lugar da barra. Visão,
profissional e situações ficam em "Filtros e opções".

## Encaixe

Se o profissional já tem paciente no horário, o formulário avisa e só salva depois de "Marcar mesmo assim"
(envia `allowDoctorOverlap: true`). Trocar horário, dia ou profissional pede de novo. O drawer de conflitos de
bloqueio faz a mesma pergunta ao reagendar. Paciente ocupado e bloqueio de agenda continuam impedindo.
Regra na API: `docs/AGENDAMENTOS_V2.md`. Prévia: `dev:chat-preview` com `?encaixe=1`, botão Agendar.

## Agendamentos na API v2

`src/api/appointments.js` usa `/v2/appointments` (contrato em
`api-agendadoutor/docs/AGENDAMENTOS_V2.md`). O calendário lê todas as páginas do período.
Erros de salvamento aparecem no campo indicado pela API; falha ao carregar a agenda
mostra o motivo, para não parecer agenda vazia. Ao remarcar, os lembretes começam
com os valores já gravados no atendimento.

O mesmo profissional não recebe dois atendimentos no mesmo horário (a verificação de
conflito e as sugestões consideram o profissional). Atendimento concluído não mostra o
botão Reagendar.

## Tipo do atendimento

Ao criar um agendamento, **Tipo do atendimento** aceita Primeira Consulta, Consulta de Avaliação, Retorno, Consulta Normal
ou Outro. A opção inicial, "Definir pelo histórico do paciente", deixa a API escolher. O detalhe mostra o tipo gravado e o
retorno recomendado. Opções em `src/utils/appointmentReturn.js`; teste: `npm run test:calendar`.

## Escolher dia e horário

`AppointmentWhen.vue` mostra o mês de um lado e os horários livres do outro, separados por manhã, tarde e noite. Embaixo ficam
as durações mais usadas e o "Até" com todas. Quem usa decide os horários (`times`, `endTimes`), o aviso de dia sem horário (`empty`)
e se está conferindo (`checking`). Hoje: criar, remarcar e agendar retorno (`CreateAppointmentModal`).
O mês é o `CalendarMini` com `free` (as setas só mudam o mês à vista); `blank` mostra o mês sem dia escolhido.

A lista de pacientes é própria (`usePatientOptions`), sem os filtros da tela Pacientes. Se falhar, mostra o motivo e **Tentar de novo**.
Remarcar e agendar retorno recebem o paciente inteiro da tela, para mostrar o nome; se vier só o id, a janela busca. O envio leva só o id.
O paciente é escolhido em lista com busca e, depois, só o nome fica à vista com "Trocar". A última etapa resume o que vai ser marcado.

## Bloqueios

`ScheduleBlockModal` termina com um resumo de quando a agenda fecha. Excluir pergunta antes. Se há pacientes no período,
`ScheduleBlockConflictResolutionDrawer` lista cada um com Remarcar, Já foi atendido, Faltou ou Cancelar; o botão que confirma só
aparece depois da escolha.

## Verificação

`npm run test:calendar` cobre cliques, permissões e skeleton da grade; `npm run test:design-system` cobre as contas. Na prévia
(`npm run dev:system-preview`), confira dia, semana e mês em computador, tablet e celular.
