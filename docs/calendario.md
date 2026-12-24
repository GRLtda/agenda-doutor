# Calendário

## Cliques em dias e horários

`src/views/pages/calendario.vue` usa VueCal 4.10.2. Na integração dessa versão,
`cell-click` tem formatos diferentes conforme a origem:

| Origem | Payload | Tratamento |
| --- | --- | --- |
| Célula de horário | `Date` | Abre o formulário de agendamento se a data for válida e não estiver no passado. |
| Célula com coluna/split | `{ date: Date, split }` | Extrai `date` e aplica a mesma validação. |
| Cabeçalho nativo de dia | `{ date: Date, split: MouseEvent }` | Ignora a criação de agendamento. O evento do mouse não é uma coluna nem uma data. |

O cabeçalho personalizado usa `@click.stop` para acionar somente
`handleDayHeaderClick`, sem propagar para o cabeçalho nativo. No desktop,
essa ação mantém a navegação de semana para dia e de mês para semana.
Datas inválidas não alteram a seleção. No celular, o cabeçalho mantém o
comportamento anterior, sem essa navegação adicional.

`utils/calendarCellClick.js` valida o payload antes de qualquer formatação:
aceita somente `Date` válido, diretamente ou em `payload.date`; rejeita
`null`, strings, objetos incompletos, datas inválidas e horários passados.
Quando recebe o evento DOM em `split`, retorna sem abrir o modal. Datas
aceitas são copiadas e o horário é formatado em `HH:mm` local, preservando
o contrato `{ date, startTime }` do formulário. Não há mudança de timezone,
API, permissões ou regras de confirmação e salvamento do agendamento.

## Encaixe

Se o profissional já tem paciente no horário, o formulário avisa e só salva depois de "Marcar mesmo assim"
(envia `allowDoctorOverlap: true`). Trocar horário, dia ou profissional pede de novo. O drawer de conflitos de
bloqueio faz a mesma pergunta ao reagendar. Paciente ocupado e bloqueio de agenda continuam impedindo.
Regra na API: `docs/AGENDAMENTOS_V2.md`. Prévia: `dev:chat-preview` com `?encaixe=1`, botão Agendar.

## Abertura no celular

Até 768px a visão já começa em "dia", então a agenda é buscada uma vez só. Até 1024px a coluna de filtros nem é
montada (ela contém um calendário inteiro); os mesmos filtros ficam na gaveta.

## Diagnóstico do erro P1

O evento Sentry `7891470da9b54a369f1c7dfe82c684ac`, de 16/10/2026 às
19:54:30 no horário de Brasília, registrou `RangeError: Invalid time value`
na rota `/calendario`, após clique em `.weekday-label`. A pilha passa por
`VueCal.selectCell`, pelo handler local e pela formatação `HH:mm`.

O handler anterior esperava sempre uma data. No clique do cabeçalho,
recebia `{ date, split: MouseEvent }`. A comparação desse objeto com
`new Date()` não o rejeitava, e a formatação do objeto provocava a exceção.
O código instalado do VueCal confirma a emissão desse formato, e os testes
reproduzem o clique no componente real.

O histórico também registra uma falha de rede no primeiro login, seguida de
login bem-sucedido. As consultas de agendamentos e bloqueios próximas ao erro
retornaram HTTP 200. Essa falha anterior não explica a exceção de formatação.
O relatório não demonstra perda de dados ou falha de salvamento: o caminho
que falhou preparava a abertura do formulário, antes de qualquer escrita.
Não copiar dados pessoais do relatório bruto para exemplos ou testes.

## Verificação

Execute `npm run test:calendar`. A suíte usa o VueCal real para confirmar o
payload do cabeçalho e a navegação isolada; também testa células simples,
splits, preservação do horário local, datas passadas e entradas inválidas.
Mocks não substituem o componente VueCal nesses testes de integração.

No aplicativo autenticado, navegue para uma semana futura e clique no nome
e no número do dia: deve abrir a visão diária, sem abrir o formulário e sem
exceção. Clique também no espaço do cabeçalho nativo. Depois clique em uma
célula futura: o formulário deve abrir com a data e o horário corretos.
Repita em uma célula passada, nas visões de dia/semana/mês e no celular;
cliques em agendamentos existentes continuam abrindo seus detalhes.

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

## Nome do paciente em coluna estreita

A largura do bloco decide o texto (`@container` em `calendario.css` e `calendario.global.css`): até 160 px o nome quebra
em duas linhas; até 90 px (dois no mesmo horário) ele ocupa também o espaço da hora. Nome e horário completos ficam na
dica ao passar o mouse. Remarcar é pelo detalhe do agendamento: a agenda não tem arrastar para remarcar.

Criar ou alterar um agendamento recarrega a agenda uma vez só.
