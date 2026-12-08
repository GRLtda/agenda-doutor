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

## Tokens semânticos do conjunto UI

`--background`, `--foreground`, `--card`, `--popover`, `--muted`, `--border`,
`--input`, `--ring` e suas variantes são definidos em OKLCH em `global.css`,
com valores próprios para `.dark`. Use esses tokens ao trabalhar nos
componentes que os adotam. `--primary` desse conjunto não é equivalente ao
azul da marca; não troque `--azul-principal` por ele automaticamente.
