# Notificações (caixa de entrada)

O sino da barra superior (`NotificationsDropdown.vue`, dentro da `TopBar`) é a
caixa de entrada dos avisos internos do usuário logado. Contrato da API e
coalescência de repetições:
[NOTIFICATIONS.md](../../api-agendadoutor/docs/NOTIFICATIONS.md) (api-agendadoutor).

## O que é

- Cada aviso é um registro `Notification` do usuário (título, corpo, tipo
  `success|warning|info|error`, dados extras e `isRead`), buscado no `/me`
  (últimos 7 dias, até 20) e somado aos pushes FCM recebidos em primeiro
  plano.
- Tipos conhecidos hoje: agendamento novo/transferido/atualizado, novo membro
  da equipe, avisos de segurança (2FA, passkey, login social), desconexão,
  prazo vencido e reconexão do WhatsApp da clínica, e avisos disparados pelo
  admin.
- Nada aqui é permissão nova: a lista é sempre só do usuário autenticado
  (`user` do registro), e marcar como lida segue a mesma regra no backend.

## Agrupamento (o fim das repetições)

Avisos iguais repetidos aparecem **uma vez só**, com selo `×N` e a hora do
primeiro:

1. **Backend:** repetições não lidas do mesmo emissor em 24h atualizam o
   mesmo registro (`occurredCount`), em vez de criar um novo — é o caso das
   quedas/reconexões rápidas do WhatsApp, que empilhavam um
   “WhatsApp reconectado” por episódio.
2. **Interface** (`utils/notifications.js`): registros iguais já gravados
   (antes da coalescência) são reunidos em uma linha, somando as contagens.
   A chave é o `dedupeKey` quando existe; senão, tipo + título + mensagem +
   escopo/conexão. A janela é de 24h em cadeia a partir da ocorrência mais
   antiga do grupo.
3. O selo do sino conta **grupos** não lidos (o que a lista mostra), com
   teto `9+` — não registros brutos.

O push em primeiro plano segue a mesma regra: entrega duplicada (mesmo
`messageId`) é ignorada, e repetição com `dedupeKey` renova o aviso existente
em vez de empilhar outro. Token FCM e listener de push são registrados uma
única vez por sessão (abrir o sino não registra outro listener).

`services/firebase.js` confere o suporte do navegador antes de iniciar o push e avisa por `messagingReady`. Sem suporte,
`messaging` fica nulo e nada é enviado ao Sentry. Teste em `tests/auth-resilience-firebase-support.spec.js` (`npm run test:auth`).

## Comportamento

- **Abrir/fechar:** clique no sino; fecha com clique fora ou `Esc`. O botão
  tem `aria-expanded`, `aria-haspopup="dialog"` e rótulo com a contagem de
  não lidas; o painel é `role="dialog"`.
- **Marcar como lida:** clicar num aviso marca o grupo inteiro como lido; se
  o aviso tem destino (`data.url`), navega em seguida (interna via router,
  externa em nova aba). “Marcar todas como lidas” aparece só com não lidas e
  mostra carregamento no botão.
- **Falha ao marcar:** erro inline (faixa vermelha) com o motivo e o próximo
  passo — nada é marcado localmente quando a API falha. Nunca `alert()` nem
  texto técnico na tela.
- **Permissão do navegador:** abrir o sino **não** pede permissão sozinho.
  Com permissão `default`/negada, o painel mostra um aviso discreto: em
  `default`, botão “Ativar notificações”; em `denied`, orientação para liberar
  nas configurações do navegador. Os avisos continuam na caixa de entrada sem
  permissão — só o push com o Agenda fechado depende dela.
- **Horários:** “Hoje às 12:28”, “Ontem às …”, “Há 6 dias às …” e data
  completa a partir de 7 dias (`formatNotificationTime`, por dia corrido).
- **Vazio:** estado compacto próprio do painel (ícone + textos curtos), sem a
  ilustração grande de página — é ausência esperada em painel pequeno.
- **iPhone (PWA):** o aviso para instalar o app continua dentro do painel,
  dispensável pelo X.

## Visual (Design System)

Painel flutuante sobre `--ds-surface`, borda `--ds-border`, raio
`--ds-radius-md`, sombra `--ds-shadow-md`, entrada `ds-pop`. Cada aviso tem
bloco de ícone de 36px (`--ds-radius-sm`) com fundo claro do tipo
(`success`/`warning`/`danger` ou azul da marca para `info`) e **ícone Lucide
por ocasião** — WhatsApp (`MessageCircle`) para escopo `whatsapp_*`, senão
`CheckCircle2`/`AlertTriangle`/`AlertCircle`/`Info` pelo tipo. Nada de
`<img>` de logo como ícone. Não lida: fundo `--ds-surface-brand`, ponto azul
à direita e título mais forte; a cor nunca é o único sinal (o texto “Não
lida” existe para leitor de tela). Especificação em
[Componentes](Design%20System/componentes.md#notificações-sino-da-topbar).

## Testes

- `npm run test:notifications` — agrupamento, horários e ícone
  (`tests/notifications.test.js`).
- `npm run test:design-system` e `npm run build` — tokens e compilação.
- Backend da coalescência e do marcar-lidas: `npm run test:notifications`
  em `api-agendadoutor`.
