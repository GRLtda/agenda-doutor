# Cores

## Paleta global da marca

Use as variáveis de [global.css](../../src/assets/css/global.css) em vez de
copiar valores hexadecimais para cada tela.

| Token | Cor atual | Uso |
| --- | --- | --- |
| `--azul-principal` | `#0057FF` | Ações principais, links, foco, barras e destaques da marca. |
| `--azul-principal-leve` | `#3B82F6` | Borda de foco/hover de cartões e numeração de subperguntas (antes usada sem estar definida). |
| `--azul-escuro` | `#1B69FF` | Variação existente para estados específicos dos componentes. O nome do token é o atual do código. |
| `--branco` | `#FFFFFF` | Superfícies e texto sobre ações coloridas. |
| `--preto` | `#1E293B` | Texto principal do corpo da aplicação. |
| `--cinza-claro` | `#F1F5F9` | Fundos neutros e ações secundárias. |
| `--cinza-texto` | `#64748B` (`--ds-slate-500`) | Texto de apoio nos componentes que adotam esse token. |

No estoque, as barras de categoria e o medidor saudável usam
`--azul-principal`. Gráficos em canvas recebem o valor resolvido da variável,
porque uma string `var(...)` não é uma cor de canvas. Não substitua o azul
da marca por uma variação lavada em cada tela. Gradientes de botões são
responsabilidade do componente compartilhado.

## Paleta primitiva

[palette.css](../../src/assets/css/palette.css) nomeia **uma vez** cada cor que o
produto já usava. Telas e componentes **não escrevem hex**: usam estes tokens
(ou os semânticos de [tokens.css](../../src/assets/css/tokens.css), que apontam
para eles). Trocar um valor ali muda o sistema inteiro.

| Família | Tokens | Observação |
| --- | --- | --- |
| Neutros (família única) | `--ds-slate-50` a `--ds-slate-900` | `slate-200` `#E2E8F0` é a borda de controle e `slate-300` o hover; `slate-900` é `--ds-text`; `slate-500`, `--ds-text-muted`. |
| Azul de apoio | `--ds-blue-50`, `-100`, `-300`, `-400`, `-500`, `-900` | Halo de foco e destaque leve (`--azul-principal-leve` = `blue-500`). O azul de ação é sempre `--azul-principal`. |
| Tons da marca | `--ds-brand-50`, `-75`, `-100`, `-200`, `-400`, `-700` | Fundos, contornos, topo do gradiente do botão (`brand-400`) e hover derivados do azul principal. |
| Índigo, violeta, roxo e fúcsia | `--ds-indigo-*`, `--ds-violet-*`, `--ds-purple-*`, `--ds-fuchsia-600` | `indigo-50` `#EEF2FF` é o fundo do avatar e `--ds-surface-brand`. |
| Estados | `--ds-red-*`, `--ds-green-*`, `--ds-emerald-*`, `--ds-amber-*`, `--ds-yellow-*`, `--ds-orange-*`, `--ds-sky-*`, `--ds-rose-*`, `--ds-pink-*` | Use os semânticos `--ds-success/warning/danger-*` quando o caso for aviso ou validação. |
| Preto e branco | `--ds-black`, `--branco` | `--branco` é definido em global.css. |
| WhatsApp | `--ds-whatsapp-chat-bg`, `-meta`, `-icon` | Só a prévia de mensagem, que imita o app; não é cor da marca. |

Regras:

- Nunca escreva `#hex` em `<style>` de tela, nem como valor de reserva em `var(--x, #fff)`. Escolha o
  token pelo **papel** da cor (texto, borda, fundo, estado); se o valor não existe, adicione-o em
  `palette.css` com nome, não copie o hex. Transparência vem de `color-mix(in srgb, var(--token) 20%, transparent)`,
  não de hex de 8 dígitos.
- `--branco`, `--azul-principal` e `--azul-escuro` em global.css são literais; nunca os troque por
  `var()` de si mesmos (a variável deixa de existir e todos os botões perdem a cor).
- **Uma família de neutros e um azul de ação.** Em 05/12/2026 o `gray` virou `slate` (cada tom
  foi para o equivalente do slate), o `blue-600`/`blue-700` e os tons de azul passaram a ser a
  marca (`--azul-principal`, `--ds-brand-*`) e 225 cinzas quase iguais (`#F3F5F8`, `#EDF2F7`,
  `#E8EDF4`...) foram fundidos no slate mais próximo (diferença de até 9 em 255 por canal).
  Não reintroduza um segundo neutro nem um azul de ação diferente da marca.
- A trava `tests/design-system-colors.test.js` falha com qualquer hex (3, 4, 6 ou 8 dígitos) em
  `<style>` ou em CSS global e detecta variável usada sem definição ou que aponta para si mesma.
  Exceção única: as três definições da marca em global.css (`--branco`, `--azul-principal`,
  `--azul-escuro`). Ficam de fora a Retrospectiva e a Lia, que têm tokens próprios, e o `tokens.css`/`palette.css`,
  onde os valores são definidos. Hex em `<template>` e em JS (por exemplo cores de gráfico passadas por
  prop) não é verificado.
- Em 05/12/2026 os últimos 537 hex de `<style>` foram migrados: cores iguais viraram o token exato e
  as próximas foram para o token mais parecido (as mais distantes, como tons de pele da Planejamento Facial
  e cinzas quentes do estoque, mudam alguns pontos de luminosidade).

## Neutros de composição

Estes valores já são usados no Financeiro e no estoque; são referências de
composição, não variáveis globais adicionais.

| Cor | Situação |
| --- | --- |
| `#0F172A` | Títulos principais e de seção. |
| `#334155` | Nomes de itens e categorias. |
| `#64748B` | Descrições, rótulos e informações secundárias legíveis. |
| `#94A3B8` | Informação terciária discreta, escalas e detalhes auxiliares. Não usar em toda a tela nem em conteúdo essencial. |
| `#F8FAFC` | Fundo neutro suave e brilho do skeleton. |
| `#F1F5F9` | Trilhos de progresso e superfícies neutras compactas. |
| `#E8EDF4` / `#E9EDF3` | Contorno de painéis e indicadores. |
| `#E2E8F0` / `#CBD5E1` | Contorno de controles; veja [Fundações](fundacoes.md#bordas). |

Esses valores existem como tokens da [paleta primitiva](#paleta-primitiva).

## Estados semânticos

Reutilize o badge ou botão responsável pelo estado. As cores abaixo refletem
o [badge financeiro](../../src/components/financeiro/FinanceiroStatusBadge.vue)
e a validação dos campos, sem criar um novo tema global.

| Estado | Texto / destaque | Fundo de apoio | Situação |
| --- | --- | --- | --- |
| Sucesso | `#047857` | `#D1FAE5` | Conclusão e estado pago. |
| Atenção | `#B45309` | `#FEF3C7` | Pendência ou estado parcial. |
| Erro | `#DC2626` | `#FEE2E2` | Falha e atraso; campos inválidos usam borda `#EF4444`. |
| Neutro | `#64748B` | `#F1F5F9` | Cancelado ou estado sem destaque. |

Tokens (em `tokens.css`, com valores próprios em `.dark`): `--ds-success-*`, `--ds-warning-*` e `--ds-danger-*` (`-text`, `-bg`, `-border`) e `--ds-warning-solid` (bolinha de pendência). Em avisos e mensagens inline use texto + fundo + contorno do mesmo estado, sempre com ícone.

Os componentes podem ter variantes específicas. Mantenha texto ou ícone
que explique o estado; não dependa somente da cor.

## Chat e tags

Tokens do [chat do WhatsApp](../chat-whatsapp.md) e das tags coloridas, em
`tokens.css`. O chat deve parecer parte do CRM, não uma cópia do WhatsApp: o
balão enviado usa um tom claro da marca e o recebido, a superfície neutra.
A prévia que imita o app (`--ds-whatsapp-*`) continua só nos modelos de mensagem.

| Token | Valor | Uso |
| --- | --- | --- |
| `--ds-chat-accent` / `-accent-bg` / `-accent-text` | `--azul-principal` / `--ds-brand-100` / `--ds-brand-700` | Destaque do chat: não lidas e enviar (texto branco); filtro ligado e nome de quem enviou. |
| `--ds-chat-bar` | `--ds-surface-subtle` | Cabeçalho da conversa e barra de digitação. |
| `--ds-chat-bg` | `--ds-surface-muted` | Fundo da área de mensagens. |
| `--ds-chat-doodle` | `rgb(15 23 42 / 0.055)` (escuro: branco 4%) | Cor dos ícones do papel de parede da conversa (máscara SVG repetida). |
| `--ds-chat-in-bg` / `--ds-chat-in-border` | `--ds-surface` / transparente | Balão recebido. |
| `--ds-chat-out-bg` / `--ds-chat-out-border` | `--ds-brand-100` / transparente | Balão enviado (no `.dark`, azul da marca a 16% e 35%). |
| `--ds-chat-meta` | `--ds-slate-600` | Hora, status (relógio, ✓, ✓✓) e origem ("Ana", "Pelo celular", "Automática"). `--ds-text-muted` dá 4,3:1 sobre o balão enviado e não passa AA. |
| `--ds-chat-scrim` | `rgb(15 23 42 / 0.55)` | Fundo da hora, da duração e do play sobre fotos e vídeos (texto em `--branco`). |
| `--ds-chat-read` | `--azul-principal` | ✓✓ de mensagem lida. Sempre acompanhado de texto para leitor de tela ("Lida"). |

Tags: o `colorKey` da API vira um par fundo + texto. Todos os pares passam AA
(4,5:1) a 12px; o chip sempre mostra o nome da tag, a cor só ajuda a reconhecer.

| `colorKey` | Fundo (`--ds-tag-*-bg`) | Texto (`--ds-tag-*-text`) | Contraste |
| --- | --- | --- | --- |
| `blue` | `--ds-blue-100` | `--ds-brand-700` | 6,3:1 |
| `green` | `--ds-green-100` | `--ds-green-700` | 4,6:1 |
| `yellow` | `--ds-yellow-100` | `--ds-yellow-700` | 4,6:1 |
| `orange` | `--ds-orange-100` | `--ds-orange-700` | 4,5:1 |
| `red` | `--ds-red-100` | `--ds-red-700` | 5,3:1 |
| `purple` | `--ds-purple-100` | `--ds-purple-700` | 5,9:1 |
| `pink` | `--ds-pink-100` | `--ds-pink-700` | 5,1:1 |
| `gray` | `--ds-slate-100` | `--ds-slate-600` | 6,9:1 |

No componente, monte o nome do token a partir do `colorKey`
(`var(--ds-tag-${colorKey}-bg)`), nunca um mapa de hex. `--ds-pink-700` entrou
na paleta para a tag rosa: `pink-600` dava 3,9:1. Tags ainda não têm valores
próprios no `.dark`.

## Tokens semânticos do conjunto UI

`--background`, `--foreground`, `--card`, `--popover`, `--muted`, `--border`,
`--input`, `--ring` e suas variantes são definidos em OKLCH em `global.css`,
com valores próprios para `.dark`. Use esses tokens ao trabalhar nos
componentes que os adotam. `--primary` desse conjunto não é equivalente ao
azul da marca; não troque `--azul-principal` por ele automaticamente.
