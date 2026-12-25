# Componentes

## Sidebar

Estrutura atual, conforme [Sidebar.vue](../../src/components/layout/Sidebar.vue):

- Largura 240px expandida e 72px recolhida; fundo branco; `border-top-right-radius: 1rem`.
- Cabeçalho com logo da clínica (32px), nome e menu de opções.
- Seções sem título (Resumo, Calendário, Atendimentos) e com título em caixa
  alta de 11px (Gestão, Marketing…); recolhida, o título vira divisória.
- Link: 14px peso 500, cor `#525866`, raio 8px; hover `#F0F2F5` com texto azul
  e deslocamento de 2px; ativo `#EEF2FF`, azul, peso 600.
- Barra azul de 3px (60% da altura, centralizada) à esquerda do item ativo, desenhada
  como `::before` do próprio item, igual à sidebar do atendimento. Ela é fixa no
  item, sem deslizar nem medir posição por JavaScript, então não atrasa ao abrir
  ou fechar submenus, recolher a sidebar ou rolar a lista. Não recrie o antigo
  indicador flutuante.
- Submenu com linha guia vertical e item ativo com borda esquerda azul.
- Rodapé com a marca Agenda Doutor e a versão.

### Menu em duas áreas

O layout usa o [AppMenu](../../src/components/layout/AppMenu.vue): uma faixa fixa de 60px com as
áreas **Clínica** e **CRM** e, ao lado, a `Sidebar` só com os itens da área (`area` em
`sidebarSections.ts`). O CRM reúne o que passa pelo WhatsApp da clínica: Chat, Funil, Mensagens,
Modelos, Workflows, Conexão e Histórico. As rotas continuam `/marketing/*` e `/workflows`.

- **Faixa:** nunca minimiza. Botões de 40px, ativo em `--ds-indigo-50` com ícone azul. Área sem
  nenhum item liberado para o cargo não aparece.
- **Trocar de área:** volta para a última tela aberta nela ou, na primeira vez, para o primeiro item liberado.
- **Minimizar:** é o botão da TopBar (`layoutStore.isSidebarCollapsed`). O menu some e o conteúdo
  ocupa o lugar. Com o mouse na faixa (100ms) ou no clique, ele abre por cima da tela; fecha 200ms
  depois de o mouse sair, com Esc, clique fora ou ao escolher um item. Passar o mouse mostra a
  outra área sem trocar de tela.
- **Celular (até 1024px):** a faixa aparece dentro do menu em tela cheia; tocar na área só troca a lista.
- **Avisos no CRM:** número de mensagens não lidas (precisa de `chat.read`) ou, sem não lidas, a
  bolinha vermelha de WhatsApp com problema. O número vem de `chat.refreshUnread()` ao abrir, ao
  voltar para a aba e a cada 60 segundos com a aba visível; não liga o tempo real nem o som do chat.

Testes em `tests/sidebar-areas.spec.js`. Para ver: `npm run dev:chat-preview` com `?menu=1`
(ou `?menu=0`, já minimizado).

### Submenu flutuante (sidebar recolhida)

> O layout não usa mais a sidebar recolhida em ícones: ao minimizar, o `AppMenu` a esconde.
> O comportamento abaixo continua no componente e vale só quando `isCollapsed` é passado direto.

Recolhida (72px), a lista não tem espaço para abrir os subitens embaixo do pai
(Prontuário, Financeiro, Estoque). Nesse estado, o item com subitens abre
um **painel flutuante ao lado da sidebar**, com o nome da categoria em caixa alta
(11px, cinza) e os subitens com ícone de 18px e texto, no mesmo desenho do item da lista
(14px peso 500; hover cinza claro com texto azul; rota atual em azul claro, peso 600).
O painel é branco, com borda `--ds-slate-200`, raio `--ds-radius-md`, sombra
`--ds-shadow-lg` e entrada de 150ms (fade com 6px de deslocamento; sem animação com
`prefers-reduced-motion`). Se a categoria tiver alerta, a bolinha vermelha aparece
também no título do painel.

Comportamento:

- **Abrir:** passar o mouse no item pai, tocar nele ou usar Enter/Espaço (o foco vai para
  o primeiro subitem). Passar de um pai para outro troca o conteúdo do mesmo painel.
- **Fechar:** 150ms depois de o mouse sair do item e do painel (tempo para chegar ao painel;
  há uma faixa transparente de 8px entre a sidebar e o card que mantém o hover), Esc
  (devolve o foco ao item pai), clique ou toque fora, clicar num subitem, trocar de rota,
  rolar a lista, redimensionar a janela ou expandir a sidebar.
- **Posição:** alinhado ao topo do item pai; se passaria do fim da tela, sobe até caber
  (margem de 12px) e rola por dentro se a tela for baixa demais.
- **Só na web:** no celular (até 1024px) a sidebar já é o menu em tela cheia, com o
  submenu na própria lista; o painel não abre. Expandida, o clique no pai continua abrindo
  o submenu na lista.
- **Implementação:** `Teleport` para o `body`, com posição fixa, porque a sidebar e a
  lista têm `overflow` e cortariam o painel. O `Teleport` fica dentro do `<aside>` para a
  sidebar continuar com uma única raiz (o layout repassa `class` a ela). Itens sem
  subitens continuam só com o `title` com o nome.
- **Acessibilidade:** o item pai é `role="button"` focável, com `aria-haspopup="menu"`,
  `aria-expanded` e `aria-label`; o painel é `role="menu"` com `role="menuitem"` nos links.

Como testar: `npm run test:sidebar` (comportamento) e `npm run dev:sidebar-preview`
(prévia isolada em `http://127.0.0.1:5188/`, com a sidebar real e rotas simuladas;
`?recolhida=0` abre expandida, `?erro-whatsapp=1` mostra o alerta em Conexão e `?nova=1` a bolinha de versão nova).

Quando o conteúdo usar o canvas `--ds-canvas`, a sidebar ganha
`border-right: 1px solid var(--ds-border)` para manter um limite nítido.

## Botões

**Visual atual do componente; raio e alturas seguem os tokens de [Controles](controles.md).** Use sempre o
[AppButton](../../src/components/global/AppButton.vue); não crie botão com
estilo local. Ao lado de campos, use `size="lg"` (44px, como o campo).

| Variante | Visual | Uso |
| --- | --- | --- |
| `primary` | Gradiente `#5B8BF7` → `--azul-principal`, texto branco, sombra leve; hover clareia e sobe 1px | Ação principal da tela ou do drawer |
| `secondary` | Gradiente verde `#34D399` → `#10B981`, mesmo anel, brilho e hover (clareia e sobe 1px) do `primary` | Confirmar, concluir |
| `outline` | Branco, borda `#E2E8F0`, sombra mínima; hover `#F9FAFB` e borda `#CBD5E1` | Ações secundárias com destaque (Editar, Exportar) |
| `default` | Cinza `#F1F5F9`, borda `#E2E8F0`, texto `#334155` | Cancelar, Voltar |
| `ghost` | Transparente, texto azul; hover `#EFF6FF` | Ação discreta, link de ação |
| `warning` | Gradiente âmbar `#FBBF24` → `#F59E0B`, receita do `primary` | Ação que exige atenção |
| `dangerous` | Gradiente vermelho `#F87171` → `#EF4444`, receita do `primary` | Excluir, cancelar atendimento |
| `inverse` | Branco com texto `--ds-brand-700`; hover `--ds-brand-75` | Ação principal **sobre fundo azul** (balão de novidade) |
| `inverse-ghost` | Transparente com texto branco; hover branco a 14% | Ação discreta sobre fundo azul |

Os quatro botões coloridos (`primary`, `secondary`, `warning`, `dangerous`) usam a mesma
receita: gradiente vertical do tom 400 para o 500, anel de 1px, brilho interno e hover
que clareia e sobe 1px. Só mudam as duas cores (`--btn-top`/`--btn-bottom` em
`AppButton.vue`). Nunca volte a cor sólida em uma variante colorida.

| Propriedade | Valor |
| --- | --- |
| Raio | 10px (`--ds-radius-control`), o mesmo dos campos |
| Altura sm / md / lg | 32 / 40 / 44px (`--ds-control-height-*`) |
| Fonte | peso 500; 14px / 15.2px / 16px |
| Foco | `outline: 2px solid var(--azul-principal)` com `outline-offset: 2px` |
| Carregamento | `loading`: spinner central, conteúdo invisível, clique bloqueado |
| Desabilitado | opacidade 0.6, `cursor: not-allowed` |
| Link | `to` transforma o botão em `router-link` com o mesmo visual |

## Cards

Fundo `--ds-surface`, borda `--ds-border`, raio `--ds-radius-lg`, sombra
`--ds-shadow-xs`. Cabeçalho com 16px × 20px e divisória
`--ds-border-subtle`; corpo com 20px. Sem sombra extra no hover se o card não
for clicável inteiro.

Indicador: rótulo 12.5px peso 600 em `--ds-text-muted`, ícone de 32px em
`--ds-surface-brand` com raio `--ds-radius-sm`, valor com `tabular-nums`.

## Tabelas e listas

**Visual atual**, no padrão da listagem de
[Pacientes](../../src/views/pages/pacientes/PatientsListView.vue). Use
sempre [AppTableList](../../src/components/global/AppTableList.vue) como
estrutura (veja [Regras de layout](../regras-layout.md)).

| Parte | Visual |
| --- | --- |
| Contêiner | Branco, borda `1px solid #E2E8F0`, raio 16px, `overflow: hidden`; filtros no topo com fundo branco e padding `1rem 1.25rem`. |
| Cabeçalho | Fixo (`sticky`), 44px de altura, fundo `#F5F6F8`, texto 12px peso 500 `#64748B`. |
| Linhas | Padding `1rem 1.25rem`, divisória `#E2E8F0`, texto 14px; hover e selecionada `#F0F4FC`. |
| Pessoa | Avatar circular de 40px com a inicial em `--azul-principal` peso 600 sobre fundo azul claro `#EEF2FF` (ou a foto). Ao lado, o nome em peso 600 `--preto` e a linha secundária em `--cinza-texto`. Profissional usa avatar de 30px. |
| Valor ausente | Pill cinza `#F1F5F9`, raio 6px, texto 13px ("Sem atendimento"). |
| Ações | Última coluna, alinhada à direita, 70px. |
| Seleção | [Checkbox](../../src/components/ui/checkbox/Checkbox.vue) na primeira coluna, 48px. |

Em telas estreitas, a tabela rola dentro do contêiner; no celular, a
listagem vira cards (como `PatientListCard`).

## Status do atendimento

Pill de 24px, `--ds-radius-full`, texto 12px peso 500, ponto de 6px, fundo
claro e borda do mesmo tom:

| Status | Texto | Fundo | Borda |
| --- | --- | --- | --- |
| Pendente | `#B45309` | `#FFFBEB` | `#FDE68A` |
| Confirmado | `#0046CC` | `#EFF6FF` | `#BFDBFE` |
| Em atendimento | `#15803D` | `#F0FDF4` | `#BBF7D0` + pulso `pulse-live` |
| Realizado | `#047857` | `#ECFDF5` | `#A7F3D0` |
| Não compareceu | `#B91C1C` | `#FEF2F2` | `#FECACA` |
| Cancelado | `#64748B` | `#F1F5F9` | `#E2E8F0` |

O texto sempre nomeia o status; a cor só reforça.

## Camadas flutuantes

| Camada | Tratamento |
| --- | --- |
| Dropdown / menu | `--ds-surface`, borda `--ds-border`, raio `--ds-radius-md`, `--ds-shadow-md`, padding 4px; itens com raio `--ds-radius-sm` e hover `--ds-surface-muted`; ação destrutiva em `--ds-text-danger`. |
| Tooltip | Fundo `#0F172A`, texto branco 12px, raio `--ds-radius-xs`. |
| Toast | No topo, ao centro. Borda `--ds-border`, raio `--ds-radius-md`, `--ds-shadow-lg`. |
| Drawer | Raio `--ds-radius-xl` no desktop, `--ds-shadow-lg`. Sempre o `StepDrawer`, com uma ou mais etapas (veja abaixo). |
| Modal | Raio `--ds-radius-xl`, `--ds-shadow-xl`, sem borda, sobre `--ds-overlay`; rodapé em `--ds-surface-subtle` com as ações à direita. |

### Balão de novidade e tag "Novo"

[FeatureBalloon](../../src/components/global/FeatureBalloon.vue) e [NewTag](../../src/components/global/NewTag.vue).
Quando usar e como criar: [Avisos de novas funcionalidades](../avisos-funcionalidades.md).

- **Balão:** fundo `--azul-principal`, texto branco, raio `--ds-radius-lg`, 356px (no celular, a largura da tela
  menos 12px de cada lado) e seta de 14px apontando para o alvo. Ícone lucide da função em bloco de 36px com
  branco a 18%, título 17px/600, texto 14px, botões `inverse` e `inverse-ghost`, X de 44px. Entra com `ds-pop`.
  Até 768px é compacto: ícone de 28px, título `--ds-font-base`, texto 13px e menos espaço interno.
- **Camada:** `z-index` 900, acima da página e abaixo de menus, drawers e modais.
- **Tag:** pílula `--azul-principal` com "Novo" em branco, 11px/600, à direita do item (no celular, ao lado do nome).
- É a única superfície azul cheia do sistema. Não use o balão para erro, cobrança ou confirmação.

### Versão e bolinha de novidade

[BrandVersionLink](../../src/components/global/BrandVersionLink.vue): símbolo, nome e versão num só link para as novidades
do site, na sidebar e no perfil do celular. Com versão ainda não aberta, mostra uma bolinha de 8px em
`--azul-principal` ao lado do número (sidebar recolhida: no canto do símbolo, com anel `--ds-surface`). O texto do link
também avisa, para não depender da cor. Azul é novidade; amarelo é pendência de segurança (`SecurityAlertDot`).
Funcionamento: [Versão no menu](../avisos-funcionalidades.md#versão-no-menu-e-bolinha-de-novidade).

### Notificações (sino da TopBar)

Caixa de entrada em `NotificationsDropdown.vue` (contrato completo em
[Notificações](../notificacoes.md)). Painel flutuante `--ds-surface`, borda
`--ds-border`, raio `--ds-radius-md`, `--ds-shadow-md`, entrada `ds-pop`,
380px (largura da tela menos 24px no celular, onde vira painel fixo sob a
TopBar). Cabeçalho com título `--ds-font-lg` 600, subtítulo com as não lidas
e “Marcar todas como lidas” em `AppButton ghost sm`; falha nessa ação é faixa
inline `--ds-danger-*` com ícone, nunca toast nem `alert()`.

Cada aviso: bloco de ícone 36px `--ds-radius-sm` com fundo claro do tipo
(`--ds-success-*`, `--ds-warning-*`, `--ds-danger-*`; azul da marca para
`info`) e **ícone Lucide por ocasião** — `MessageCircle` para WhatsApp,
`CheckCircle2`/`AlertTriangle`/`AlertCircle`/`Info` pelo tipo; sem `<img>` de
logo. Título `--ds-font-base`, mensagem `--ds-font-sm` em até 2 linhas,
horário `--ds-font-xs` tabular à direita (“Hoje às 12:28”…). Não lida:
fundo `--ds-surface-brand`, ponto azul de 7px e texto “Não lida” para leitor
de tela — a cor nunca é o único sinal, e não há barra lateral colorida.
Repetições iguais são agrupadas com selo `×N` e hora do primeiro aviso.

### Paginação

`AppPagination` é o **único** padrão, igual em todos os tamanhos de tela:
resumo à esquerda (“Mostrando 1 - 20 de 63 resultados”), navegação no centro
(primeira/anterior, **números sempre visíveis**, próxima/última) e salto
“Página [valor] de N” à direita. Botões com altura do controle `sm` (32px),
raio `--ds-radius-sm`, borda `--ds-border`; página atual em azul da marca
com texto branco e `aria-current="page"`. Setas desabilitadas mantêm o
quadro, com texto `--ds-text-subtle` sobre `--ds-surface-subtle`.

No celular só muda o arranjo: resumo centrado na primeira linha e a
navegação completa centrada na segunda. **Não** esconder os números nem
trocar o salto por um “1 / 4” em tela pequena (era assim e destoava do
desktop); o salto “Página x de y” é o único item ocultado ≤768px, por falta
de espaço. Telas com rolagem própria (Pacientes, Workflows, Estoque) podem
manter as molduras compactas já documentadas nas suas listagens, mas o
miolo (resumo, números, setas, salto) é sempre este componente.

## Sidebar com etapas (`StepDrawer`)

Modelo interativo, web e celular: [modelo-sidebar-etapas.html](modelo-sidebar-etapas.html).
Contrato e regras: [Sidebar com etapas](../sidebar-etapas.md).

| Parte | Regra |
| --- | --- |
| Título | 20px, peso 600, **sem ícone**; subtítulo 14px em `--ds-slate-500`; informação opcional à direita (desce para uma linha no celular). |
| Fechar | Web: só o círculo de fora do `SideDrawer`. Celular (até 768px): só o X de 36px dentro do cabeçalho. Nunca os dois. |
| Etapas | Barras de 4px de mesma largura: concluída `--ds-emerald-500`, atual `--azul-principal`, futura `--ds-border`. Nome “N. Nome” e resumo vivo (resumo só na web). |
| Rodapé | Voltar (Cancelar na etapa 1) na ponta esquerda; Continuar (ação final na última) na ponta direita; 0 a 2 botões do meio centralizados, secundários, com ícone. Web 40px, celular 44px. |
| Celular | Voltar só ícone; 1 botão do meio com ícone e nome curto, 2 só com ícone; Continuar ocupa o resto. |
| Erro de envio | Faixa vermelha acima dos botões com o motivo; o botão final vira “Tentar finalizar de novo”. Sem toast. |
