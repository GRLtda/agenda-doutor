# Chat do WhatsApp: prompt para o Claude Design

Prompt para gerar as telas do chat. Contrato de dados em
[chat-whatsapp.md](chat-whatsapp.md). Copie o bloco abaixo inteiro.

---

```text
Você é designer de produto sênior. Desenhe as telas do CHAT DO WHATSAPP de um CRM
para clínicas de estética e saúde (Agenda Doutor). Público: recepcionistas,
gerentes e profissionais da clínica, que atendem pacientes pelo WhatsApp da
clínica durante o dia inteiro, muitas vezes com pressa e no celular.

## Identidade visual (obrigatório)
Use o Design System do projeto: docs/Design System/ (README, fundacoes, cores,
controles, componentes, formularios, layout, carregamento, animacoes,
acessibilidade) e a vitrine docs/Design System/vitrine.html.
- Cores, bordas, raios, sombras, espaçamentos e durações só por tokens --ds-*
  (ex.: --ds-surface, --ds-surface-subtle, --ds-border, --ds-text,
  --ds-text-muted, --ds-radius-md, --ds-radius-control, --ds-shadow-md,
  --ds-space-4, --ds-success-*, --ds-warning-*, --ds-danger-*). Nunca hex.
  Balões e tags já têm tokens próprios: --ds-chat-* e --ds-tag-{cor}-bg/-text
  (docs/Design System/cores.md#chat-e-tags).
- Reaproveite componentes existentes: AppSearchInput (busca), AppTabs (filtros),
  AppButton, AppIcon, FormInput (textarea que cresce sozinha, sem resize),
  StyledSelect, Switch, AppEmptyState, AppSkeleton, AppDropdownActions,
  GalleryDialog (foto em tela cheia), BottomSheet (celular).
- Toda lateral com formulário usa o StepDrawer (título sem ícone + subtítulo
  cinza, barras de etapa de 4px, rodapé com Cancelar/Voltar à esquerda e ação
  principal à direita, X interno só no celular). Modelo:
  docs/Design System/modelo-sidebar-etapas.html.
- Estados vazios seguem docs/estados-vazios.md (SVG simples, centralizado).
- Erros: mensagem humana em português explicando o motivo e o próximo passo,
  nunca termos técnicos; erro de campo aparece no próprio campo.
- O chat deve parecer parte do CRM, não um clone do WhatsApp. Os balões ficam
  sóbrios: enviados em um tom claro da cor da marca, recebidos em superfície
  neutra.

## Telas a entregar (desktop 1440px e celular 375px)

### 1. Balão flutuante (todas as telas)
a) Fechado: botão circular no canto inferior direito com ícone de conversa e
   badge com o número de mensagens não lidas (99+). Pulso suave ao chegar
   mensagem nova (respeitar prefers-reduced-motion).
b) Aberto (painel ~400x640, sombra --ds-shadow-xl): cabeçalho com "Conversas",
   filtros em abas (Minhas · Sem responsável · Todas, cada uma com contador),
   busca, lista compacta e botão "Abrir em tela cheia". Ao clicar numa conversa,
   o painel vira a conversa com botão voltar.
c) WhatsApp desconectado: aviso dentro do painel com atalho "Conectar em
   Marketing → Conexão".

### 2. Marketing → Chat (tela cheia, 3 colunas)
Coluna 1 — Conversas (~340px):
- Busca (nome, celular, últimos 4 dígitos), abas Minhas / Sem responsável /
  Todas, filtro por tag e por status (Abertas, Pendentes, Finalizadas,
  Arquivadas), botão "Nova conversa".
- Item: foto (ou inicial em círculo azul claro), nome, prévia da última
  mensagem com ícone do tipo (📷 Foto, 🎤 Áudio 0:12, figurinha, documento),
  hora relativa, ✓/✓✓/lido da última enviada, badge de não lidas, avatar
  pequeno de quem está atendendo, tags (no máximo 2 + "+1"), ícones de fixada e
  silenciada. Estado "digitando…" no lugar da prévia.
- Fixadas no topo, separadas por uma linha sutil.
Coluna 2 — Conversa:
- Cabeçalho: foto, nome, celular formatado, "Paciente" com link quando vinculado,
  responsável atual, e ações: Assumir / Liberar, Transferir, Finalizar /
  Reabrir, menu (fixar, silenciar, arquivar).
- Mensagens agrupadas por dia ("Hoje", "Ontem", "12 de dezembro"), balões com
  hora e status (relógio = na fila, ✓ enviado, ✓✓ entregue, ✓✓ em destaque =
  lido, ícone de alerta = falhou com o motivo e o botão "Reenviar").
- Diferencie a origem das mensagens enviadas com um rótulo discreto: enviada
  por "Ana" (equipe), "Pelo celular" e "Automática" (confirmação, lembrete).
- Tipos: texto (links clicáveis), foto (miniatura, abre em GalleryDialog), vídeo
  (miniatura + play + duração), áudio e voz (player com onda, velocidade 1x/1.5x/2x),
  figurinha (sem balão, 120px), documento (ícone pelo tipo, nome, tamanho,
  baixar), localização (cartão com link do mapa), resposta citada (faixa com a
  mensagem original), reações (emoji sob o balão), mídia baixando (skeleton) e
  mídia indisponível (aviso com o motivo).
- Rolagem infinita para cima, botão "↓ novas mensagens" com contador.
- Rodapé de digitação: anexar (foto/vídeo, documento, figurinha), emoji,
  respostas rápidas ("/" abre a lista filtrada), campo que cresce até 6 linhas,
  gravar áudio (segurar ou clicar; mostra tempo e onda; cancelar arrastando) e
  enviar. Prévia do anexo antes de enviar, com legenda.
- Conversa com outra pessoa: o rodapé vira o aviso "Esta conversa está com Ana",
  com "Transferir para mim" para quem pode transferir.
- "Fulana está digitando…" quando alguém da equipe digita na mesma conversa.
Coluna 3 — Dados do cliente (~320px, recolhível):
- Foto grande, nome editável, celular com copiar, "Ver no WhatsApp".
- Paciente vinculado: nome, idade, próximo atendimento, último atendimento,
  total de atendimentos e botões "Abrir paciente" e "Agendar". Sem vínculo:
  "Vincular a um paciente" (busca) e "Cadastrar paciente".
- Tags: chips coloridos com remover e "Adicionar tag" (lista com busca e criar).
- Notas internas (só a equipe vê): lista com autor e data, campo para nova nota,
  apagar.
- Mídias trocadas: grade de miniaturas com "Ver todas".
- Bloquear contato (Switch com confirmação).

### 3. Laterais (StepDrawer)
- Transferir conversa: busca de pessoas da equipe com foto, cargo e quantas
  conversas cada uma está atendendo; mensagem opcional.
- Nova conversa: etapa 1 escolhe paciente (busca) ou digita celular
  (PhoneInputWithDDI); etapa 2 escreve a primeira mensagem ou escolhe um modelo.
- Gerenciar tags: lista com cor, nome e quantidade de contatos; criar/editar com
  nome e seletor de 8 cores (blue, green, yellow, orange, red, purple, pink, gray),
  mapeadas para a paleta.
- Respostas rápidas: lista com atalho (/endereco), título e texto; criar/editar.

### 4. Estados
- Vazios: nenhuma conversa ainda (com atalho para conectar o WhatsApp), nenhuma
  conversa no filtro, busca sem resultado, conversa não selecionada (coluna do
  meio), cliente sem notas, sem mídias.
- Carregando: skeleton da lista, das mensagens e do painel do cliente.
- Erros: falha ao carregar a lista (tentar de novo), WhatsApp desconectado
  (faixa de aviso no topo do chat), arquivo grande demais ou tipo não aceito
  (erro no próprio anexo), armazenamento da clínica cheio, conversa assumida por
  outra pessoa agora mesmo, sem permissão.
- Conexão em tempo real perdida: faixa discreta "Reconectando…".

### 5. Celular (375px)
Lista de conversas em tela inteira → conversa em tela inteira com voltar → dados
do cliente em BottomSheet. Balão flutuante acima da navegação inferior. Áreas de
toque de no mínimo 44px.

## Acessibilidade
Contraste AA, foco visível, navegação por teclado (↑/↓ na lista, Enter abre,
Esc fecha o painel), aria-live para mensagens novas, textos alternativos nas
mídias, status com ícone + texto para leitores de tela (não só cor).

## Entregáveis
Telas em alta fidelidade para desktop e celular, com os estados acima, uma folha
de componentes novos (item de conversa, balão por tipo, player de áudio, chip de
tag, barra de digitação, cabeçalho da conversa) indicando quais tokens --ds-*
cada parte usa, e anotações de interação (animações com as classes de
src/assets/css/motion.css e durações --ds-duration-*).
```
