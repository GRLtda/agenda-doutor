# Chat do WhatsApp: front do CRM

> **Estado:** implementado. API em `api-clinic` (`/v2/chat`), contrato completo em
> [api-clinic/docs/chat/ROTAS.md](../../api-clinic/docs/chat/ROTAS.md). Desenho das
> telas no canvas [Chat do WhatsApp — Agenda Doutor](https://claude.ai/artifact/EUw6ZFDqmp1Zdh6GLjfqjS)
> e briefing em [prompt de design](chat-whatsapp-prompt-design.md).

## Superfícies

| Superfície | Onde | Conteúdo |
|---|---|---|
| Balão flutuante | [`ChatWidget`](../src/features/chat/components/ChatWidget.vue), montado (assíncrono) no `DefaultLayout` | Botão com badge de `unreadMessages` (99+) e pulso ao chegar mensagem; painel 400×640 com lista compacta → conversa, "Abrir em tela cheia" e aviso de WhatsApp desconectado |
| Marketing → Chat | Rota `marketing/chat` (`marketing-chat`), [`ChatView`](../src/views/pages/marketing/pages/ChatView.vue), item "Chat" na sidebar de Marketing (recurso de plano `marketing_chat`) | Três colunas: conversas, conversa e dados do cliente |
| Depuração | Rota `marketing/chat/depuracao` (`marketing-chat-debug`), interna: sem link no CRM e desligada por padrão na API | Eventos, contatos e mensagens da sincronização; ver [Depuração](chat-whatsapp-debug.md) |

- **Balão desligado** (pedido em 24/12/2026): o `ChatWidget` saiu do `DefaultLayout`; o chat abre só em Marketing → Chat. O que segue sobre o balão vale para quando ele voltar.
- **WhatsApp desconectado:** sem conversa, a lista vira o convite **Conectar o WhatsApp** (Marketing → Conexão); com conversas, elas continuam e uma faixa traz o mesmo botão. Quem não tem `marketing.conexao` lê para pedir ao gerente.
- O balão fica acima do botão da Lia (mesmo canto) e oculto em `marketing/chat`,
  em telas `fullscreen`, para quem não tem `chat.read` e quando o WhatsApp está
  desconectado e o resumo não tem nenhuma conversa.
- `?c=<id>` em `marketing/chat` abre a conversa (é o que o "Abrir em tela cheia" usa).
- No celular (até 768px): lista em tela cheia → conversa em tela cheia com voltar →
  dados do cliente em `BottomSheet`; o balão abre o painel em tela cheia.
- O painel do cliente é a terceira coluna quando a tela do chat tem 1060px ou mais de largura (janela de 1366px com o menu aberto); com menos, abre por cima da conversa só quando a pessoa pede, e Esc fecha. No celular a folha fica no endereço (`&dados=1`): o voltar do aparelho fecha só ela. Começa fechado e abre ao clicar no nome. A preferência aberto/fechado fica em
  `localStorage` (`chat:panel-open`).
- Na tela cheia do chat, o botão da Lia sobe para não cobrir o botão de enviar
  (classe `chat-page-open` no `body`).

## Modo simples e modo equipe

A API devolve `teamMode` em `GET /summary` (`CHAT_TEAM_MODE`, desligado por padrão) e a store expõe `chat.teamMode`.

| | Simples (padrão) | Equipe |
|---|---|---|
| Ideia | WhatsApp Web dentro do Agenda: caixa única, qualquer pessoa com `chat.send` responde | Cada conversa tem um responsável |
| Filtros da lista (um botão **Filtrar** só) | Mostrar (Todas, Não lidas, Arquivadas) e tag | Também **Quem atende** (Todas, Minhas, Sem responsável) e as situações Abertas, Pendentes e Finalizadas |
| Item da lista | Nome, selo de paciente, hora, prévia, tags em pontos, não lidas | O mesmo, com linha de tags e responsável |
| Cabeçalho | Agendar ou Vincular paciente, menu e dados do cliente | Mais Assumir, Transferir, Finalizar/Reabrir |
| Responder | Nunca trava nem assume | Assume; conversa de outra pessoa fica bloqueada |
| Avisos | De todas as conversas não silenciadas | Pula as que estão com outra pessoa |

Conversas finalizadas no modo equipe continuam em "Todas" no modo simples. O que está abaixo
sobre responsável, assumir e transferir vale só para o modo equipe.


### Visual

- Três blocos cinza-claros de raio 16px, com cartões brancos dentro, que terminam na mesma linha. No celular a lista e a conversa ocupam a tela inteira, uma de cada vez, e o voltar do aparelho fecha a conversa.
- As iniciais têm a cor da situação (`contactSituation` em `chatFormat.js`): verde para paciente, violeta para quem não é paciente, vermelho para bloqueado. O cabeçalho da conversa escreve a situação ao lado do ponto, como legenda.
- Desenhos da família `AnimatedIcon`; `chatIcons.js` liga os nomes do `chatFormat` a eles.
- Desconectado e sem conversa: um bloco só na largura toda, com **Conectar o WhatsApp** como único botão principal.
- No painel do cliente, só o que está preenchido aparece. Mudar o nome, abrir no WhatsApp, desvincular e bloquear ficam nos três pontos.
- Rolagem: se a pessoa está no fim, continua no fim quando a área muda de altura (imagem carregando, teclado, caixa de escrever crescendo).

## Arquivos

| Arquivo | Papel |
|---|---|
| [`src/api/chat.js`](../src/api/chat.js) | Chamadas `/v2/chat` |
| [`src/stores/chat.js`](../src/stores/chat.js) | Store Pinia: resumo, permissões, lista, mensagens, contatos, notas, tags, respostas rápidas, digitação e eventos |
| [`src/features/chat/chatFormat.js`](../src/features/chat/chatFormat.js) | Funções puras: cor de tag, erro amigável, datas, prévias, status, links, validação de anexo, filtros e ordem |
| [`src/features/chat/chatRealtime.js`](../src/features/chat/chatRealtime.js) | Socket.io (`socket.io-client` carregado sob demanda) |
| [`src/features/chat/chatMedia.js`](../src/features/chat/chatMedia.js) | URL assinada de mídia, só em memória |
| `src/features/chat/components/` | Telas e laterais (abaixo) |

## Carregamento e desempenho

1. O `ChatWidget` chama `chat.init()`: `GET /summary` (badge e `permissions`). Com
   403/404 o chat fica desligado (`chat.denied`) e nada mais é chamado.
2. Conecta o Socket.io (`path: '/realtime'`, `auth.token` sempre com o token atual).
   `session:expired` ou desconexão pelo servidor → renova o token e reconecta.
   Depois de reconectar: recarrega o resumo, a primeira página da lista e a conversa aberta.
3. A lista (`GET /conversations`, 30 por página, cursor) só é buscada quando o balão
   ou a tela abre. Rolagem infinita por `IntersectionObserver`; busca com espera de
   300 ms; requisições antigas são canceladas (`AbortController`).
4. Ao abrir uma conversa: mensagens (40, `before` ao rolar para cima mantendo a
   posição), contato e notas. `POST /read` quando há não lidas, com 300 ms de espera,
   e de novo quando chega mensagem com a conversa visível e rolada até o fim.
5. Tudo que não é a primeira pintura é assíncrono: o balão, o painel do cliente,
   as laterais e o `socket.io-client` ficam em pedaços separados do bundle.
6. A lista usa `shallowRef` + `Map` (troca objetos inteiros, sem reatividade profunda),
   `content-visibility: auto` nos itens e um único `ResizeObserver`/`requestAnimationFrame`
   na rolagem das mensagens. Só um áudio toca por vez.
7. Ao sair da conta (`auth.isAuthenticated` falso) o socket fecha e conversas,
   contatos e notas saem da memória (`chat.teardown()`).

## Cache e velocidade

Tudo em memória do navegador (some ao recarregar a página), com limites para nunca crescer sem fim:

| O que | Como funciona | Limite |
|---|---|---|
| Lista por aba/filtro (Minhas, Sem responsável, Todas, status, tag) | Stale-while-revalidate: voltar a uma aba já vista mostra a lista **na hora** e a rede atualiza em silêncio (sem esqueleto; se a atualização falhar, a lista fica). Busca por texto nunca é guardada | 6 filtros (LRU), validade de 10 min |
| Aquecimento das outras abas | Depois de carregar a lista, em tempo ocioso, busca as outras abas (uma de cada vez, 600 ms entre elas) para o clique ser instantâneo | só abas "Em aberto" sem tag |
| Mensagens das conversas abertas | Abrir de novo é instantâneo; entra em tempo real como sempre | 15 conversas (a aberta e as com envio pendente/falho nunca saem) |
| Dados de conversas para os avisos | Só para o nome/foto do aviso de mensagem nova | 50 |

Cache é limpo em `chat.teardown()` (saiu da conta). Nada de conteúdo vai para `localStorage`.
**Início do CRM:** o `ChatWidget` só chama `chat.init()` quando o navegador está ocioso (no máximo 4 s depois) e nada espera o chat: se a API demorar, só o balão atrasa.

## Eventos

| Evento | Ação no front |
|---|---|
| `chat:message.created` | Anexa na conversa carregada; troca a otimista com o mesmo `clientMessageId` (mesmo se o evento chegar antes da resposta do POST) |
| `chat:message.updated` | Substitui pelo `id` (status, mídia pronta, reação, falha); mantém a prévia local até a mídia ficar `stored` |
| `chat:message.removed` | Remove pelo `messageId` |
| `chat:history.synced` | Entraram mensagens antigas em pacote: a conversa já carregada busca de novo uma vez (400 ms depois do último aviso), sem perder o que está na tela |
| `chat:conversation.updated` | Atualiza ou insere (fixadas no topo, depois `lastMessageAt`); some da lista se saiu do filtro, exceto a conversa aberta; durante uma busca só atualiza as que já estão na lista. Resumo recarregado com espera de 1,2 s |
| `chat:typing` | "Bia está digitando…" por 4 s na lista e na conversa, ignorando o próprio usuário. Aceita também `{ conversationId, contact: { name? } }` para o **cliente** digitando no WhatsApp (mesmo visual, estado `typing[id].contact`); a API ainda não emite esse formato, ver [Limitações](#limitações-conhecidas) |
| `chat:message.created` (recebida) | Além de anexar: som e aviso animado, ver [Avisos de mensagem nova](#avisos-de-mensagem-nova) |

O front envia `chat:typing` no máximo a cada 2 s enquanto a pessoa digita.

## Envio

- Texto: `clientMessageId` (UUID) por mensagem, balão na hora com relógio (`queued`).
  Rascunho por conversa guardado só em memória.
- Falha local (sem resposta, 4xx/5xx) → `status: failed`, motivo da API abaixo do
  balão e **Reenviar**, que repete o POST com o mesmo `clientMessageId`. Falha que
  vem do servidor (`chat:message.updated` com `failed`) usa `POST /messages/:id/retry`.
- Mídia: menu Anexar (Foto ou vídeo, Documento, Figurinha), colar imagem ou arrastar
  o arquivo. Prévia com legenda antes de enviar. Validação local mostra o erro no
  próprio anexo (imagem até 10 MB, figurinha até 500 KB, demais até 16 MB, executáveis
  bloqueados); a API revalida.
- Voz: clique no microfone para gravar (lixeira descarta, avião envia) ou segure e
  solte para enviar; arrastar 60px para a esquerda cancela. `MediaRecorder` em
  ogg/opus ou webm, até 5 min, onda ao vivo; envia `kind=voice` com `durationSec`.
  Sem permissão do microfone aparece a mensagem pedindo para liberar.
- Respostas rápidas: digitar `/` abre a lista filtrada por atalho ou título
  (↑/↓, Enter ou Tab escolhe, Esc fecha). Também pelo botão ⚡.
- Emojis: [`ChatEmojiPicker`](../src/features/chat/components/ChatEmojiPicker.vue), com busca em
  português, categorias e usados recentemente (`localStorage` `chat:emojis`, só os emojis).
- Mensagem com botões (Anexar): prévia ao vivo e imagem opcional. O Whatszu não junta imagem e
  botões, então `sendInteractiveWithImage` manda a imagem, espera ela sair e manda os botões.
- Responder: botão no balão (ao passar o mouse) mostra a faixa "Respondendo…"; o
  envio leva `replyToId`. Clicar na citação rola até a mensagem original.
- Enter envia, Shift+Enter quebra linha.
- Maiúscula automática como no celular: primeira letra e começo de cada frase (depois de `.`, `!`, `?` ou quebra de linha) via `capitalizeSentences`, só ao acrescentar texto (nunca briga com quem apaga) e fora das respostas rápidas (`/`). O campo também leva `autocapitalize="sentences"` para teclados móveis.

## Barra de digitação bloqueada

| Situação | Aviso | Ação |
|---|---|---|
| `assignedTo` é outra pessoa | "Esta conversa está com Ana." | **Transferir para mim** para quem tem `chat.transfer` |
| Contato bloqueado | Desbloqueie no painel do cliente | — |
| WhatsApp desconectado | Conecte de novo para enviar | **Conectar** (Marketing → Conexão) |
| Sem `chat.send` | O perfil só pode ler | — |

Conversa sem responsável: enviar já assume na API e o front mostra "Você está
atendendo" na hora; o botão **Assumir** continua no cabeçalho.

## Cabeçalho da conversa

Foto ou iniciais, nome, situação e celular (no modo equipe, o responsável; ou "digitando…"). Com paciente vinculado: **Agendar**, que abre o
agendamento já com ele escolhido (exige `atendimentos.create`), e **Abrir ficha do paciente**
no menu. Sem vínculo: **Vincular paciente**. No balão, tudo isso fica no menu.
No modo equipe, também: **Assumir**, **Transferir**, **Finalizar**/**Reabrir** e menu (Liberar, Fixar,
Silenciar, Arquivar). Abaixo de 1100px, no balão e com o painel do cliente aberto em janelas de até 1500px, as ações vão para o menu.
Quando a posse muda durante uma ação (`CHAT_ASSIGNED_TO_OTHER`,
`CHAT_ASSIGNMENT_CONFLICT`), aparece o toast com o motivo e a conversa é buscada de novo.
Avisos abaixo do cabeçalho: WhatsApp desconectado, "Reconectando…" e conversa
finalizada/arquivada.

## Mensagens

- Agrupadas por dia (rótulo fixo no topo ao rolar: Hoje, Ontem, "12 de dezembro").
  Sequências do mesmo lado/autor em até 5 min ficam juntas; a primeira mostra a
  origem das enviadas, dentro do balão: nome de quem enviou (só se foi outra pessoa), "Pelo celular" ou "Automática".
- Status com ícone e texto para leitor de tela: relógio (Na fila), ✓ (Enviada),
  ✓✓ (Entregue), ✓✓ azul (Lida), alerta (Não enviada).
- Tipos: texto com links (renderizados como texto, nunca HTML), foto e vídeo (miniatura,
  abre no `GalleryDialog`), áudio/voz (onda, 1x/1,5x/2x, ←/→ avançam 5 s), figurinha
  (120px, sem balão), documento (ícone, nome, tamanho, baixar), localização (cartão
  com link do mapa), citação, reações, mídia baixando (skeleton) e indisponível
  (`failureReason`).
- Balões com um canto menor na primeira mensagem de cada sequência (recebidas à esquerda, enviadas à direita). Mensagem que chega com a conversa aberta (enviada ou recebida) entra com animação de balão; o histórico carregado não anima.
- "Digitando…" aparece como um balão de três pontos no fim da conversa.
- Botão "↓ N novas" quando chega mensagem com a rolagem longe do fim. Mensagens
  recebidas são anunciadas por `aria-live`.

## Fundo da conversa

Papel de parede estilo WhatsApp, repetido sem fim: [`chat-doodle.svg`](../src/assets/chat/chat-doodle.svg) (ícones de telefone, câmera, coração, relógio… e a marca do Agenda) usado como **máscara** de um `::before` em `ChatMessageList`, com a cor vinda de `--ds-chat-doodle` (claro e escuro). O tile é 384×384 e emenda sem costura. Para trocar os ícones, gere o SVG de novo com ícones lucide e a marca de `src/assets/logo_brand.svg`, mantendo `fill`/`stroke` pretos (só o alfa importa).

## Avisos de mensagem nova

- A store (`notifyInbound`) trata toda `chat:message.created` recebida: ignora se a conversa está aberta com a aba visível, se está silenciada, se é de outra pessoa da equipe, se a mensagem tem mais de 2 min ou se já foi avisada (por `id`).
- **Som:** [`chatNotify.js`](../src/features/chat/chatNotify.js) gera dois toques curtos com Web Audio (sem arquivo). O navegador só libera áudio depois de um clique ou tecla; o primeiro gesto destrava. No máximo um som a cada 1,2 s. O botão de volume no cabeçalho do balão liga/desliga (`localStorage` `chat:sound`).
- **Aviso animado:** o `ChatWidget` mostra um cartão acima do botão com a foto, o nome e a prévia (até 2 linhas), anel pulsando no avatar e barra de tempo (6 s, pausa ao passar o mouse). Mensagens seguidas da mesma conversa atualizam o mesmo cartão (máx. 3). Clicar abre a conversa; o X dispensa. Na tela cheia do Chat o balão fica oculto: só toca o som.

## Mídia

- Miniaturas vêm em `media.thumbnailUrl` (15 min). Original (foto em tela cheia,
  vídeo, áudio, figurinha sem miniatura, documento) via
  `GET /messages/:id/media?variant=original`, pedido só na hora do uso.
- [`chatMedia.js`](../src/features/chat/chatMedia.js) guarda a URL **só em memória**
  até 1 min antes de vencer (no máximo 300 entradas) e evita pedidos duplicados.
  Nada vai para `localStorage` nem para o estado persistido.
- Prévia de envio usa `URL.createObjectURL`, liberada ao trocar ou remover o anexo.

## Dados do cliente

[`ChatContactPanel`](../src/features/chat/components/ChatContactPanel.vue): foto,
nome, celular com copiar. Nos três pontos: mudar o nome (`displayName`, erro no campo), abrir no WhatsApp,
desvincular e bloquear.
Paciente vinculado: idade, total de atendimentos, última visita e próximo horário ligados por uma linha, **Agendar**
(abre o agendamento com o paciente escolhido) e **Abrir ficha**. Sem vínculo: **Vincular a
um paciente** (lateral com busca) e **Cadastrar paciente**, que abre
`/pacientes/novo` com nome e celular pré-preenchidos via `history.state`
(`patientPrefill`), para o celular não ir para a URL. Tags com remover e
"Adicionar tag" (busca, marca/desmarca, até 20). Notas internas (até 2000
caracteres; apagar para autor, gerente ou dono). Mídias trocadas: até 9 miniaturas
das mensagens já carregadas e o total `mediaCount` (a API não tem lista de mídias).

Escritas no contato exigem `chat.assign`.

## Laterais (StepDrawer)

| Lateral | Etapas | Observações |
|---|---|---|
| [Transferir conversa](../src/features/chat/components/ChatTransferDrawer.vue) | 1 | Equipe ativa (`GET /employees`) com foto e cargo; quem já atende sai da lista. A API não tem mensagem de transferência nem contagem por pessoa |
| [Nova conversa](../src/features/chat/components/ChatNewConversationDrawer.vue) | 2 | Paciente (busca) ou celular (`PhoneInputWithDDI` + nome); depois primeira mensagem ou resposta rápida. Erros de celular/paciente voltam para a etapa 1 no campo |
| [Tags](../src/features/chat/components/ChatTagsDrawer.vue) | 1 | Lista com cor e quantidade de contatos; criar/editar com nome e 8 cores; apagar com confirmação |
| [Respostas rápidas](../src/features/chat/components/ChatQuickRepliesDrawer.vue) | 1 | Busca; atalho normalizado (minúsculas, sem espaços); título e texto |
| [Vincular paciente](../src/features/chat/components/ChatLinkPatientDrawer.vue) | 1 | Busca de pacientes (`GET /patients?search`) |

Tags e respostas rápidas ficam no menu ⋯ ao lado do título "Conversas".
A busca de paciente é o `ChatPatientPicker`, também do funil: a pessoa escolhida fica sozinha, com **Trocar**; o erro dela aparece logo abaixo.

## Componentes

| Componente | Uso |
|---|---|
| `ChatConversationList` | Lupa que abre no lugar (`PatientSearch`), **Filtrar** (`GalleryFilter`), título que diz o que está na lista, ↑/↓/Home/End, grupos **Fixadas** e **Recentes**, estados vazio/erro/carregando. `compact` no balão |
| `ChatConversationItem` | Foto, nome, hora relativa, prévia com ícone do tipo, status da última enviada, badge, tags (2 + "+N"; 1 no compacto), fixada, silenciada, responsável |
| `ChatConversation` | Cabeçalho, avisos, mensagens, barra de digitação e visualizador de mídia |
| `ChatMessageList`, `ChatMessage`, `ChatAudioPlayer` | Mensagens |
| `ChatComposer` | Barra de digitação |
| `ChatContactPanel` | Dados do cliente |
| `ChatAvatar`, `ChatTagChip`, `ChatEmpty`, `ChatPatientPicker` | Peças internas |
| [`AppTextarea`](../src/components/global/AppTextarea.vue) | Textarea compartilhado do Design System ([contrato](Design%20System/formularios.md#apptextarea)) |

Estados vazios usam `AppEmptyState` com as ilustrações
`src/assets/illustrations/chat-empty.svg` e `chat-select.svg`
([Estados vazios](estados-vazios.md)).

## Erros

Seguem [Mensagens de erro](Design%20System/acessibilidade.md#mensagens-de-erro):
`chatErrorMessage` mostra o `message` da API; sem resposta, "Não conseguimos falar com
o servidor. Confira a internet e tente de novo."; 429 pede para esperar. Erros com
`fields` vão para o campo (nome do contato, nota, tag, atalho, celular). Falhas sem
campo: toast (ações da conversa) ou o próprio lugar (mensagem não enviada, anexo,
lista e mensagens com "Tentar de novo", `error` do StepDrawer).

## Permissões no front

Tudo vem de `summary.permissions` (`chat.can()`); a API revalida.

| Permissão | Mostra |
|---|---|
| `chat.read` | Balão, tela e lista |
| `chat.send` | Barra de digitação e "Nova conversa" |
| `chat.assign` | Assumir, Liberar, Finalizar/Reabrir, Arquivar, editar contato, tags do contato, notas, vínculo e bloqueio |
| `chat.transfer` | Transferir qualquer conversa e "Transferir para mim" (sem ela, quem atende pode passar a própria conversa) |
| `chat.tags_manage` | Criar/editar/apagar tags |
| `chat.quick_replies_manage` | Criar/editar/apagar respostas rápidas |
| `chat.debug` | A tela [de depuração](chat-whatsapp-debug.md) (só o dono) |

## Tags

`colorKey` (`blue`, `green`, `yellow`, `orange`, `red`, `purple`, `pink`, `gray`)
vira o par `var(--ds-tag-<colorKey>-bg)` / `var(--ds-tag-<colorKey>-text)` de
`tokens.css` (`tagStyle()`), nunca hex. Cor desconhecida cai em `gray`. Tabela e
contraste em [Cores → Chat e tags](Design%20System/cores.md#chat-e-tags).

## Cores do chat

Balões, fundo, hora/status, "lido" e o fundo escuro sobre fotos usam os tokens
`--ds-chat-*` (cores do Agenda: enviado azul-claro da marca, recebido branco); detalhes em
[Cores → Chat e tags](Design%20System/cores.md#chat-e-tags).

## Acessibilidade

Foco visível em todos os botões; ↑/↓ na lista e Enter abre; Esc fecha popovers,
cancela resposta e fecha o balão; `role="log"` e `aria-live` para mensagens novas e
badge; status e origem com texto para leitor de tela; mídias com texto alternativo;
áreas de toque de 40–44px; animações (pulso, digitando, shimmer, gravação) desligadas
com `prefers-reduced-motion`.

## Limitações conhecidas

- O "digitando" do **cliente** depende de um evento de presença do provedor (Whatszu) que a API ainda não recebe; o front já exibe quando `chat:typing` trouxer `contact`.
- - Áudio: o WhatsApp só reproduz OGG/Opus ou MP4/AAC. O CRM grava em OGG (Firefox) ou MP4 (Chrome/Edge 126+, Safari); navegador antigo que só grava WebM recebe da API o aviso para atualizar o navegador (não há conversão no servidor).
- A foto do contato só é baixada quando chega mensagem (job `contact-photo`) e depende de o contato permitir a foto; sem ela aparece a inicial.
- Sem lista de mídias na API: "Mídias trocadas" mostra só as das mensagens carregadas.
- Sem contagem de conversas por pessoa na lateral de transferência.
- A aba "Todas" não tem contador (o resumo só traz `mine` e `unassigned`).
- Não há envio de reação pelo CRM (só exibição).
- "Agendar" abre a agenda sem pré-selecionar o paciente.

## Testes

```powershell
npm run test:chat
```

[`vitest.chat.config.js`](../vitest.chat.config.js) roda `tests/chat-*.spec.js`:
funções de formato (cores, erros, datas, links, anexos, filtros, ordem), store
(permissão, paginação sem duplicar, troca da otimista mesmo com evento antes do POST,
falha e reenvio com o mesmo `clientMessageId`, filtro em tempo real, digitação) e
componentes (item, falha com Reenviar, links sem HTML, barra bloqueada, Enter e "/").
A [depuração](chat-whatsapp-debug.md) tem `tests/chat-debug.spec.js`. Também rode `npm run test:design-system` e `npm run build`.

Para ver sem login nem banco: `npm run dev:chat-preview` → http://127.0.0.1:5190/
([vite.chat-preview.config.js](../vite.chat-preview.config.js), API e tempo real simulados
em `tests/chat-preview/`, com digitação e mensagem nova chegando sozinhas). Parâmetros:
`?papel=recepcionista` (sem transferir e sem gerenciar), `?wa=off` (WhatsApp desconectado),
`?erro=1` (envio falha com o motivo da API), `?vazio=1` (nenhuma conversa) e
`?papel=dono` (libera a [depuração](chat-whatsapp-debug.md), com `?erro-debug=1` para simular falha).

No app real: `npm run dev`, entre com uma clínica que tenha WhatsApp conectado e abra
Marketing → Chat ou o balão no canto inferior direito.

## Botões e listas

Em **Anexar → Botões e listas** (`ChatInteractiveDrawer`, um `StepDrawer` de uma etapa) a equipe envia uma mensagem com até 3 botões
ou uma lista de até 10 linhas. Modelos prontos em `src/features/chat/chatInteractive.js`: informações da clínica, confirmar consulta,
preparo e cuidados, avaliação (lista de 1 a 5 estrelas), link/telefone e personalizada. Cada botão de resposta tem uma ação quando o
paciente toca: só registrar, responder com um texto, chamar a recepção, confirmar, cancelar (com segundo toque) ou pedir para remarcar
uma consulta. Botões de link e ligação não executam ação.

- Validação local (`interactiveError`) espelha os limites do WhatsApp e mostra o erro na faixa do painel; a API valida de novo.
- O texto das ações fica só no servidor: o balão (`ChatMessage`) mostra título, texto e rótulos, nunca a resposta automática.
- Botões de consulta pedem paciente vinculado e consulta futura (`GET /v2/chat/conversations/:id/appointments`).
- A resposta do paciente chega como mensagem citando os botões; ações de recepção viram nota de sistema centralizada
  (`type: 'system'`) e a conversa passa a **pendente**.
- Envio otimista e reenvio como texto (`sendInteractive` na store). Contrato completo: `api-clinic/docs/chat/BOTOES.md`.
- Prévia local: `npm run dev:chat-preview` simula o envio e as consultas.

## Texto, visualização única e celular

- `formatText` aplica `*negrito*`, `_itálico_`, `~riscado~` e `` `código` `` sem HTML. Sem lookbehind (iOS anterior ao 16.4). Prévias usam `plainText`.
- `viewOnce`: cartão "Foto de visualização única". `unsupported`: "Mensagem para ver no celular". `media.status: 'remote'`: botão "Carregar foto".
- No celular a janela respeita `safe-area-inset-top` e tem o X também dentro da conversa.
- O botão da Lia some com o chat aberto (`body.chat-page-open` e `body.chat-widget-open`).
- `waiting`: "Aguardando mensagem". O conteúdo entra sozinho no mesmo balão quando o celular da clínica responde.
- Topo da conversa: `askPhone` pede 50 mensagens ao celular da clínica (`messages/older`); chegam em tempo real e a posição de leitura é mantida. `thread.phone`: `idle`, `asking`, `empty` (25 s sem resposta).

## Mídia e galeria

- Prévia borrada (`media.previewUrl`): vem junto com a mensagem do WhatsApp e aparece na hora, enquanto o arquivo baixa.
- Conversa antiga (`media.status: 'remote'`): foto (até 10 MB) e figurinha são pedidas sozinhas quando chegam perto da tela (`requestRemote`, no máximo 4 por vez). Vídeo, áudio e documento esperam o toque.
- `ChatMediaViewer`: todas as fotos e vídeos já carregados da conversa. Arrastar, setas do teclado ou miniaturas. Baixa só o original da vez e das vizinhas; perto do começo pede as mensagens mais antigas e continua na mesma foto.

## Horário

O chat mostra sempre o horário de Brasília (`America/Sao_Paulo`), seja qual for o fuso do aparelho. Use `timeHM`, `dayLabel`, `shortDateTime` e afins de `chatFormat.js`, nunca `getHours()`.
