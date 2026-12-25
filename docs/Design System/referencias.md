# Referências e decisões do

## Inspirações

| Referência | O que aproveitamos |
| --- | --- |
| [shadcn/ui](https://ui.shadcn.com/) | Borda fina + sombra mínima, raio por token, foco em anel. |
| [Untitled UI](https://www.untitledui.com/) | Escala de sombras em tom frio e estados de input. |
| [Radix Themes](https://www.radix-ui.com/themes) | Escalas de cinza e camadas de superfície. |
| Referências enviadas pelo produto | Botões macios com brilho interno; grade de estados de input (default, filled, hover, focus, disabled, error com ícone e mensagem). |
| Drawers de anexar anamnese e termo | Padrão de celebração de conclusão e troca de etapa ([Animações](animacoes.md)). |

## Decisões

Todas as decisões abaixo foram tomadas em 10/11/2026.

| Pergunta | Escolha |
| --- | --- |
| Elevação de cards | Borda + sombra leve (estilo shadcn). |
| Escala de raio | 6 / 8 / 10 / 14 / 18 / full. |
| Estados de input | Iguais à referência: hover escurece a borda, foco azul com halo de 3px, erro vermelho com halo, ícone e mensagem. |
| Fundo do conteúdo | Canvas cinza-azulado `#F6F8FB`; sidebar branca. |
| Preservados | Estrutura da sidebar, paleta da marca, variantes e cores dos botões. |
| Barra do item ativo da sidebar | Fixa no item (`::before`, 3px, 60% da altura), igual ao atendimento; sem indicador flutuante que desliza. |
| Prioridades do DS | Grid, animações, espaçamento, tipografia, ícones, acessibilidade, microcopy e gráficos. |
| Largura do conteúdo | Contêiner por tipo: fluido para listas, agenda e dashboards; 960px para detalhes; 720px para formulários. |
| Espaçamento | Base 4px. |
| Breakpoints | 520 / 768 / 1024 / 1280. |
| Celebração | Só em conclusões importantes (anamnese/termo, paciente, agendamento, pagamento, atendimento finalizado). |
| Ritmo | Rápido: 120 / 200 / 320ms; 480ms para troca de etapa. |
| Momentos animados | Drawer, modal e menus; entrada de listas; feedback de ações. Contagem de números fica opcional. |
| Variantes da celebração | Sucesso verde + informação azul; erro nunca celebra. |
| Botões, campos e tabela | Mantidos como os componentes documentados; botões e campos agora compartilham raio, altura e borda (linha abaixo). |
| Cores em telas | Sem hex em `<style>`: paleta primitiva em `palette.css` (4.516 usos trocados em 181 arquivos). Em seguida os neutros foram unificados em uma só família (slate) e os azuis soltos passaram para o azul da marca (`--azul-principal` e `--ds-brand-*`); `--azul-principal-leve` passou a ser definida. Os últimos 537 hex de `<style>` e os valores de reserva `var(--x, #hex)` foram migrados: hoje o teste falha com qualquer hex (só as 3 cores da marca em global.css são literais). Trava em `tests/design-system-colors.test.js` (05/12/2026). |
| Controles lado a lado | Um só raio (10px, `--ds-radius-control`), alturas 32/40/44, borda `#E2E8F0` com hover `#CBD5E1`, foco com `--ds-ring`; visual em `.ds-control` e busca em `AppSearchInput`. Pedido do produto (05/12/2026): botões e campos vizinhos divergiam em raio, borda e fundo. |
| Player de vídeo | Acionador de velocidade transparente sobre a barra, lista clara compartilhada e saída da barra deslizando para baixo; respeita movimento reduzido. |
| Campos de formulário | Sempre componentes existentes; nunca input nativo. Textarea cresce sozinha, sem redimensionamento manual. |
| Mudanças no Design System | Quando o produto pedir uma mudança ou disser que não gosta de algo coberto, o agente atualiza o Design System sozinho na mesma entrega. |
| Mensagens de erro | Sempre tratadas, amigáveis, com o motivo e o próximo passo; sem termos técnicos nem textos genéricos. |
| Estados semânticos e modo escuro | Tokens `--ds-success/warning/danger-*` (texto, fundo, contorno) e bloco `.dark` em `tokens.css`, adicionados para o login social e o perfil (19/11/2026). Mensagens inline sempre com ícone. |
| Sidebar (com etapas, de etapa única ou de leitura) | Um padrão só, no componente `StepDrawer`, para **toda** sidebar (a varredura de 07/12/2026 migrou as 24 que ainda montavam cabeçalho e rodapé à mão) ([Sidebar com etapas](../sidebar-etapas.md), modelo em [modelo-sidebar-etapas.html](modelo-sidebar-etapas.html)): título sem ícone, barras de 4px no lugar das bolinhas, X de fechar dentro do cabeçalho só no celular (na web só o círculo de fora do `SideDrawer`), Voltar e Continuar nas pontas e até 2 botões no meio, centralizados. Etapa futura não é clicável. Pedido do produto (05/12/2026): sidebars despadronizadas (ícone num, sem ícone noutro) incomodavam os clientes. |
| Submenu da sidebar recolhida | Painel flutuante ao lado do item (hover, foco ou toque) com o nome da categoria e os subitens com ícone e texto, em vez de só um `title` com o nome do pai. Antes não havia como chegar aos subitens sem expandir a barra. Pedido do produto (07/12/2026). Detalhes em [Componentes](componentes.md#submenu-flutuante-sidebar-recolhida). |
| Dropdowns | Lista flutuante sem setas nas pontas, barra fina e arredondada (`.ds-scroll`, `controls.css`), e saída `ds-menu` que sobe e some. Antes a barra do Windows aparecia com setas e o menu parava 200ms antes de sumir (`opacity` do estado `is-positioned` vencia a classe de saída). Pedido do produto (05/12/2026). |
| Botões coloridos | `secondary`, `warning` e `dangerous` têm o gradiente do `primary`; antes eram cor sólida e pareciam outro componente. Pedido do produto (05/12/2026). |
| Período | O seletor nunca fica em branco: sem filtro mostra "Todo o período" (`empty-label`); aceita datas em texto. |
| Prefixo nos seletores | Seletor de filtro sem `<label>` leva sempre prefixo ("Status:", "Profissional:") pela prop `prefix` do `StyledSelect`; omita só quando não fizer sentido. |
| Fundo do conteúdo | Fundo e raio no `.main-content`, não no contêiner atrás dele. |
| Seleção em tabelas | `AppTableList` mostra a barra de seleção com menu "Ações" a partir dos slots `#selection-actions`/`#selection-buttons`; a posição é uma prop. |
| Etapas e avisos em formulário de página | `FormAlert` (erro, info, sucesso) segue a linguagem do `StepDrawer`; ver [Componentes compartilhados](../componentes-compartilhados.md). Tokens novos `--ds-blue-50` e `--ds-blue-100` na paleta. |
| Cartões da aba Segurança | Iguais ao `content-card` das outras abas do perfil: borda 1px `--ds-border`, raio `--ds-radius-md`, fundo `--ds-surface`, sem sombra (mudar de aba não pode alterar o contorno). Selo de status é `StatusPill`; aviso é `FormAlert` (variante `warning` e prop `borderless`). Modal de segurança usa `--ds-radius-xl`. Ver [Modal de segurança](../security-modal.md). |
| Nome | Documentação única "Design System", sem numeração de versão. |
| Código de verificação | `VerificationCodeInput` compartilhado: seis casas centralizadas no espaço disponível, compostas por FormInput; a aparência vem de `.ds-control` (raio 10px e foco/erro idênticos aos demais controles), com dígitos centralizados, colagem/autofill e navegação por teclado. Login, perfil e confirmação de identidade usam o mesmo componente. Pedido do produto em 12/12/2026. |
| Notificações e paginação padronizadas | Caixa de entrada do sino refeita como painel DS (`NotificationsDropdown`): ícone Lucide por tipo/ocasião em bloco claro (sem logo `<img>`), sem barra lateral, horários por dia corrido e repetições agrupadas com `×N` — no front e por coalescência de 24h na API, para não empilhar “WhatsApp reconectado”. Paginação vira padrão único (`AppPagination`): números visíveis em qualquer tela; no celular só muda o arranjo (resumo em cima, navegação centrada), sem o “1 / 4” alternativo. Informação lateral de cabeçalho de filtros fica sempre à direita, nunca centralizada. Pedido do produto em 18/12/2026 (prints do sino e do Histórico de Atividades). |
| Balão de novidade e tag "Novo" | Um só componente (`FeatureBalloon` + `NewTag`) alimentado por catálogo, azul da marca, com ícone da função; o que já foi visto fica na API, por pessoa. `AppButton` ganhou `inverse` e `inverse-ghost` para fundo azul. Pedido do produto em 22/12/2026, no lançamento de cargos e permissões. |
| Texto longo | `AppTextarea` é o componente único: visual do `FormInput`, cresce até 240px e nunca é redimensionado à mão. |
| Escolha dentro da confirmação | `AppConfirmDialog` aceita, no slot padrão, uma opção que muda o efeito do botão ("também as próximas"). |
| Celular: letra e toque | Campos com 16px em tela de toque, textos com no mínimo 12px, área de toque maior no `Checkbox` (o desenho continua com 18px), fechar da sidebar com 44px e balão de novidade compacto. Pedido do produto em 23/12/2026. |
| Avatar da equipe | `TeamAvatar`: foto, ou inicial azul. Quem saiu: `UserMinus` em círculo cinza (`--ds-border`, ícone `--ds-text-muted`) no lugar da foto, sem etiqueta. Pedido do produto em 23/12/2026. |
| Chat do WhatsApp e tags | Tokens `--ds-chat-*` (fundo, balão recebido neutro, balão enviado em `brand-75`, meta e "lido") e `--ds-tag-{cor}-bg/-text` para as 8 cores de `colorKey`, todos com contraste AA; `--ds-pink-700` na paleta. O chat parece o CRM, não o WhatsApp. Definidos com o desenho das telas do chat (08/12/2026); ver [Cores → Chat e tags](cores.md#chat-e-tags). |
| Textarea compartilhado | `AppTextarea`: `.ds-control`, `resize: none`, cresce até `maxRows` e erro no campo; modo `bare` para barras de digitação. Criado com o chat (08/12/2026); ver [Formulários → AppTextarea](formularios.md#apptextarea). |
| Fundo sobre fotos | `--ds-chat-scrim` (`rgb(15 23 42 / 0.55)`) atrás de hora, duração e play em fotos e vídeos do chat (08/12/2026). |
| Posição do aviso | Toast no topo, ao centro: embaixo ele cobria os botões de ação. Correção de 23/12/2026. |
| Identificação na tela | Nunca ID interno. Detalhe do agendamento mostra dia e horário na etiqueta. Correção de 23/12/2026. |
| Texto em espaço estreito | Quebra em duas linhas em vez de cortar (cartões do Resumo e agenda). Correção de 23/12/2026. |
| Versão no menu | A marca com a versão é um link para as novidades (`BrandVersionLink`), com bolinha azul enquanto a pessoa não abrir a versão nova. Pedido do produto em 23/12/2026. |
| Atendimentos mais limpo | Fundo branco, colunas em `--ds-surface-subtle` sem borda e sem faixa colorida (a cor fica no ícone), contagem em cinza, título 24px, cartão com o horário de início em destaque (17px, mesma cor do ícone da coluna) e "até" em cinza, sem avatar, telefone sem +55 e sem etiqueta de lembrete e Cancelar só com X (`aria-label`). Troca quadro/lista só com ícones, na altura do período (40px). Botões mantêm o gradiente e seguem a cor da coluna, só nesta tela (quadro e lista): Confirmar `primary` (azul), Iniciar `secondary` (verde); Continuar usa a variante nova `progress` (roxo, `--ds-violet-400`/`-500`) e, no menu da lista, o item `progress` do `AppDropdownActions`. Período com `compact`. Uma tela por vez: as demais seguem como estavam. Pedido do produto em 25/12/2026. |
| Resumo centrado no dia | A tela responde "como está meu dia e o que faço agora". Fundo branco e painéis em `--ds-surface-subtle` (raio 16px), como em Atendimentos. De cima para baixo: saudação, data e horário da clínica; o dia (total em 48px, barra dividida pela situação e o paciente atual ou próximo com a ação); agenda de hoje numa lista só (`TodayList`), em cartões, com início e "até", faixa na cor da situação e botão sem ícone, de largura fixa (104px; 96px no celular). Fechada, mostra seis a partir de quem é a vez. Ao lado, na mesma altura da agenda, "Para resolver" (Atrasados, Sem confirmação, Anamneses) e "Próximos dias", ambos com `BarRow`: número grande, título, detalhe e a barra colorida. Linha zerada continua no lugar e diz que está em dia. Sem ícones nas listas: a cor fica na barra e na faixa. O atalho dos aniversários fica no título de "Próximos dias", único caminho para a tela. Cores e nomes das situações vêm de `src/utils/appointmentStatus.js`; contas em `src/utils/todaySummary.js`. Pedido do produto em 25/12/2026. |
| Calendário leve, com cor suave | Grade branca com contorno e raio 16px, linhas quase invisíveis, sem barra de rolagem à mostra, hoje com fundo azul de 4% e o número no degradê da marca. A cor vai para os atendimentos: da família do cartão da Agenda de hoje (Resumo): fundo liso, sem degradê, com 8% da cor da situação sobre branco, sombra leve na mesma cor, contorno de 45%, faixa de 4px na cor cheia, e as letras da lista: horário em cima com peso 600, nome com peso 500 e o resto em cinza. Texto colorido (etiqueta de situação) usa o tom puro (`statusTones`, em `appointmentStatus.js`): misturar com cinza ou preto deixa ele apagado. Realizado e cancelado não perdem cor, e o nome do cancelado não é riscado. Nenhum cartão é cheio; o atendimento em andamento ganha um ponto pulsando na cor dele. Bloqueio é vermelho (`--ds-red-500`), listrado, com o nome numa etiqueta cheia. O detalhe do agendamento usa as mesmas cores. Painel de 252px à direita, que abre e fecha. Trocar de período desliza o conteúdo. Barra dividida por cores é um fundo só (`barBackground`, em `calendarLayout.js`), nunca peças separadas, que desalinham com o zoom da tela. Regras em [calendario.md](../calendario.md). Pedido do produto em 25/12/2026. |
| Celular com cara de aplicativo | Até 768px: barra de vidro embaixo (`MobileTabBar`), com a lente na largura do nome da aba e o "+" no degradê da marca; sem barra em cima, com busca e avisos só no Resumo; gavetas sobem de baixo com cantos de 24px; a página entra pelo lado da aba escolhida. O vidro (`LiquidGlass`) é só para o que flutua no celular. Regras em [barra-celular.md](../barra-celular.md). Pedido do produto em 25/12/2026. |
| Cartão que muda de coluna voa | Nos quadros, o item vai de uma coluna à outra à vista da pessoa, com o resultado escrito antes de sair (`useCardFlight`). Primeiro em Atendimentos. Pedido do produto em 25/12/2026. |

Registre novas decisões nesta tabela sempre que o Design System mudar.
