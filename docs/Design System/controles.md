# Controles: campos, selects, buscas e botões lado a lado

Documento canônico de como **todo controle interativo** se parece e se
comporta. Existe para um único objetivo: quando dois controles estão na mesma
linha (busca + seletor de profissional + período + botão), eles têm a **mesma
altura, o mesmo raio, a mesma borda e o mesmo fundo**. Nada de um mais
arredondado que o vizinho, nem de borda `#e2e8f0` ao lado de `#cbd5e1`.

Código: [controls.css](../../src/assets/css/controls.css) (classe
`.ds-control`) e os tokens em [tokens.css](../../src/assets/css/tokens.css).

## A regra

> O visual de um controle vive em **um lugar só**: a classe `.ds-control` e os
> tokens `--ds-control-*`, `--ds-border-control*` e `--ds-radius-control`.
> Nenhuma tela copia borda, raio, altura ou foco de campo para o próprio CSS.

Se um controle parece diferente do vizinho, a correção é fazê-lo usar o
componente compartilhado, nunca igualar à mão com `:deep()` (foi assim que
Pacientes, Workflows, Financeiro e Galeria divergiram).

## Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `--ds-radius-control` | 10px | Raio de **todo** controle interativo: botão, campo, select, busca, período. |
| `--ds-control-height-sm` | 32px | `AppButton size="sm"` (ações dentro de linha de tabela ou card). |
| `--ds-control-height-md` | 40px | `AppButton size="md"` (padrão; cabeçalho de página, rodapé de drawer). |
| `--ds-control-height-lg` | 44px | `AppButton size="lg"`. |
| `--ds-control-height` | 44px (= lg) | Altura de `FormInput`, selects, busca, período, telefone, senha, valor. |
| `--ds-border-control` | `#E2E8F0` | Borda de repouso de qualquer controle. |
| `--ds-border-control-hover` | `#CBD5E1` | Borda no hover. |
| `--ds-border-focus` | `--azul-principal` | Borda em foco ou lista aberta (com `--ds-ring`). |
| `--ds-border-danger` | `#EF4444` | Borda em erro (em foco, `--ds-ring-danger`). |
| `--ds-control-bg` | `--ds-surface` | Fundo (branco). |
| `--ds-control-bg-disabled` / `--ds-control-text-disabled` | `#F1F5F9` / `#94A3B8` | Desabilitado. |
| `--ds-control-shadow` | `--ds-shadow-xs` | Sombra mínima de repouso. |
| `--ds-control-padding-x` | 0.875rem | Padding horizontal de selects e buscas. |
| `--ds-control-placeholder` / `--ds-control-icon` | `--ds-text-subtle` | Placeholder e ícones dentro do campo. |

## Estados da classe `.ds-control`

| Estado | Como ativa | Resultado |
| --- | --- | --- |
| Repouso | (padrão) | Borda `--ds-border-control`, fundo branco, sombra mínima. |
| Hover | `:hover` | Borda `--ds-border-control-hover`. |
| Foco / aberto | `:focus`, `:focus-within`, `.is-open` | Borda azul + halo `--ds-ring`. |
| Erro | `.is-error` ou `.has-error` | Borda `--ds-border-danger`; em foco, halo `--ds-ring-danger`. |
| Desabilitado | `:disabled` ou `.is-disabled` | Fundo `--ds-control-bg-disabled`, texto cinza, `not-allowed`. |

## Letra no celular

Até 768px em tela de toque, todo `input`, `textarea` e `select` usa 16px, por uma regra única em `controls.css`:
abaixo disso o iPhone dá zoom ao focar o campo. Não repita na tela. No computador nada muda.
Campo com letra maior de propósito (`VerificationCodeInput`) repõe o próprio tamanho com `!important`.

## Quem já usa

| Controle | Componente |
| --- | --- |
| Texto, e-mail, número, CPF, CEP | [FormInput](../../src/components/global/FormInput.vue) |
| Senha | [PasswordInput](../../src/components/global/PasswordInput.vue) |
| Valor em reais | [CurrencyInput](../../src/components/global/CurrencyInput.vue) |
| Telefone com DDI | [PhoneInputWithDDI](../../src/components/global/PhoneInputWithDDI.vue) |
| Seleção simples / com busca / múltipla (prefixo no filtro: veja abaixo) | [StyledSelect](../../src/components/global/StyledSelect.vue), [SearchableSelect](../../src/components/global/SearchableSelect.vue), [StyledMultiSelect](../../src/components/global/StyledMultiSelect.vue) |
| Período de datas | [AppDateRangePicker](../../src/components/global/AppDateRangePicker.vue) |
| **Busca** | [AppSearchInput](../../src/components/global/AppSearchInput.vue) |
| **Código de verificação (6 caixas)** | [VerificationCodeInput](../../src/components/global/VerificationCodeInput.vue) |
| Botão | [AppButton](../../src/components/global/AppButton.vue) (mesmo raio e alturas) |

### Seletor sobre vídeo

Opção de pessoa da equipe leva `person`: o `StyledSelect` mostra o `TeamAvatar` antes do nome
([Avatar da equipe](../equipe.md#avatar-da-equipe)). "Todos os profissionais" ganha um ícone de grupo, para alinhar os nomes.

O `StyledSelect` aceita `overlay` para um acionador compacto e transparente sobre
controles de vídeo escuros. A lista continua clara e usa o menu padrão. Informe
`aria-label` quando não houver rótulo visível. Campos de formulário e filtros
continuam usando a apresentação padrão.

### Prefixo nos seletores de filtro

Todo `StyledSelect` de filtro (sem `<label>` acima) leva prefixo, para a pessoa ver o que
está filtrando sem abrir a lista: `<StyledSelect prefix="Status:" :prefix-icon="Filter" ... />`.
`prefix-icon` é opcional; o slot `#prefix` continua valendo para casos especiais. Só deixe sem
prefixo quando não fizer sentido (campo de formulário com `label`).

### Período: `AppDateRangePicker`

O seletor sempre mostra o que a tela está exibindo: as duas datas ou, sem filtro de data,
"Todo o período" (`empty-label` troca o texto). Nunca "Início até Fim" em branco. Aceita
`Date` ou texto (`'2026-12-01'`).

Com `compact`, o botão tem 40px e texto curto ("Hoje, 25 de dez", "10 a 18 de dez", de
`src/utils/periodLabel.js`), e abre um calendário de um mês
([AppPeriodCalendar](../../src/components/global/AppPeriodCalendar.vue), feito com `reka-ui`; não use direto na tela; o mês em si é o [AppPeriodMonth](../../src/components/global/AppPeriodMonth.vue), que filtros com menu próprio podem mostrar direto):
pontas no azul da marca, miolo em `--ds-brand-75` e um ponto no dia de hoje. O primeiro clique marca o início e o
segundo, o fim; repetir o mesmo dia escolhe só ele. O período só muda na segunda escolha. Por enquanto só
Atendimentos usa; as outras telas migram uma por vez, a pedido do produto.

### Rolagem das listas flutuantes: `.ds-scroll`

Dropdowns, menus de ações e listas de opções usam `.ds-scroll` (`controls.css`): sem setas nas
pontas, trilho transparente, barra fina e arredondada. Não use `scrollbar-width` nem
`scrollbar-color` nesses elementos: o Chrome passa a desenhar a barra clássica do Windows, com setas.
A animação de abrir e fechar é `<Transition name="ds-menu">` ([Animações](animacoes.md)).

### Busca: `AppSearchInput`

Todo campo de busca de lista, filtro, modal ou drawer usa `AppSearchInput`.
Não escreva `<input type="search">` com ícone e botão de limpar à mão.

```vue
<AppSearchInput v-model="search" placeholder="Nome, CPF ou telefone" aria-label="Buscar paciente" />
```

| Prop / evento | Descrição |
| --- | --- |
| `v-model` | Texto digitado. |
| `placeholder`, `aria-label` | Texto de apoio; o rótulo de leitor de tela cai no placeholder. |
| `clearable` (padrão `true`) | Botão "Limpar busca" quando há texto. |
| `autofocus`, `disabled`, `name`, `inputAttrs` | Repassados ao `<input>`. |
| `@enter` | Enter no campo (emite o valor). |
| `@clear` | Disparado depois que o botão limpa o texto (o `update:modelValue` com `''` também é emitido, então um debounce em `@update:model-value` já cobre a limpeza). |

O componente ocupa 100% da largura do contêiner; defina a largura com `class`
na tela (`width: 300px`, `flex: 1`).

### Código de verificação: `VerificationCodeInput`

Campo de código em **seis caixas** (códigos por e-mail, assinatura de termos). Cada dígito é um
`FormInput` — a aparência vem de `.ds-control` (borda, fundo, raio, foco com halo, erro e
desabilitado), e o CSS do componente cuida só do **layout do dígito**: caixa quadrada
(`aspect-ratio`), número grande e centralizado em `tabular-nums`. Não sobrescreva borda, raio,
altura ou fundo dele em telas: a guarda do Design System
(`npm run test:design-system`) falha. Colagem, autofill (`one-time-code`) e navegação por teclado
são do próprio componente.

## Botões no topo de um bloco

No topo de um bloco (`PatientPanel`, lista de Pacientes) todo botão é `AppButton size="sm"`: mesma altura, mesmo raio e mesma borda,
inclusive a lupa e o Filtrar. Só a cor muda: `outline` para apoio e `primary` para a ação principal, que é uma só por bloco.
Não misturar com pílula, círculo ou link solto. Botão só com ícone é quadrado. No celular todos passam a 40px.

## Botões na mesma linha de campos

- Botão ao lado de um campo usa **`size="lg"`** (44px), a mesma altura do campo.
  Botão sozinho no cabeçalho ou no rodapé usa o padrão `md` (40px).
- Botão neutro ao lado de campo usa `variant="outline"`: a borda, o fundo e a
  sombra dele são os mesmos tokens do campo.
- Botão que alterna estado (por exemplo "Selecionar" na galeria) continua
  `AppButton`; só o estado ativo ganha uma classe local de cor.
- Uma linha de filtros pode usar a classe `.ds-toolbar` (flex com gap de 12px
  e sem margem inferior nos filhos) para o alinhamento não depender de CSS local.

## O que não fazer

- Não escrever `border`, `border-radius`, `height`, `min-height` ou `box-shadow`
  de campo em CSS de tela, nem sobrescrever `.form-input`, `.select-button`,
  `.input-wrapper` ou `.period-trigger` com `:deep()`.
- Não criar um botão `<button>` com visual próprio para uma ação que cabe em
  `AppButton`.
- Não usar hex de borda, fundo ou foco de campo; use os tokens acima.
- Não usar `border: 1.5px`: toda borda de controle é de 1px.

## Como verificar

1. Rode `npm run test:design-system`: falha se uma tela sobrescrever a aparência dos
   controles com `:deep()` ou escrever uma busca à mão. Exceções aceitas (com motivo)
   ficam nas listas `ALLOWED_*` de [design-system-controls.test.js](../../tests/design-system-controls.test.js):
   campos de autenticação no celular (alvo de toque de 52px), a busca embutida no
   painel de pastas da galeria e o diálogo de busca da Lia (visual próprio).
2. Rode `npm run dev:controles` (porta 5185): mostra os componentes reais lado a lado
   (linha de filtros, campos, erro, desabilitado e botões) sem login nem API.
3. Abra uma tela com filtros em linha (Pacientes, Produtos, Galeria,
   Financeiro > Contas) e confira que busca, selects, período e botões têm a
   mesma altura e o mesmo raio.
4. Procure resíduos: `git grep -nE ":deep\(\.(form-input|select-button|input-wrapper|period-trigger)"` em `src`
   não deve achar overrides de borda, raio ou altura.
5. `npm run build` deve compilar sem erros.
