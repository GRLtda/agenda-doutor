# Formulários

Todos os campos compartilham a mesma aparência definida em [Controles](controles.md)
(classe `.ds-control`): mesma altura, raio, borda, hover, foco e erro. Este documento
registra as regras de uso de cada campo. Exemplo na seção
Formulários da [vitrine](vitrine.html#formularios).

A regra de exibição de erros por campo do [AGENTS.md](../../AGENTS.md)
continua valendo: o erro que o usuário pode corrigir fica no input, nunca em toast.

## Regra obrigatória: use os componentes que já existem

Nenhum campo de formulário pode ser um `<input>`, `<select>` ou `<textarea>`
nativo sem estilo. Use sempre o componente compartilhado correspondente:

| Necessidade | Componente |
| --- | --- |
| Texto, e-mail, número, CPF, CNPJ, CEP, telefone simples | [FormInput](../../src/components/global/FormInput.vue) (`cpfMask`, `cnpjMask`, `cepMask`, `phoneMask`) |
| Senha | [PasswordInput](../../src/components/global/PasswordInput.vue) |
| Código de verificação de seis dígitos | [VerificationCodeInput](../../src/components/global/VerificationCodeInput.vue), composto por `FormInput` |
| Valor em reais | [CurrencyInput](../../src/components/global/CurrencyInput.vue) |
| Telefone com país (DDI) | [PhoneInputWithDDI](../../src/components/global/PhoneInputWithDDI.vue) (a lista mostra sempre todos os países; os que combinam com o DDI digitado, como `+1`, sobem para o topo, sem texto de recomendação) |
| Seleção simples | [StyledSelect](../../src/components/global/StyledSelect.vue) |
| Seleção com busca | [SearchableSelect](../../src/components/global/SearchableSelect.vue) |
| Seleção múltipla | [StyledMultiSelect](../../src/components/global/StyledMultiSelect.vue) |
| Modelo de mensagem | [MessageTemplateSelect](../../src/components/global/MessageTemplateSelect.vue) |
| Período de datas | [AppDateRangePicker](../../src/components/global/AppDateRangePicker.vue) |
| Checkbox | `FormInput type="checkbox"` ou [Checkbox](../../src/components/ui/checkbox/Checkbox.vue) em tabelas |
| Opção ligar/desligar | [Switch](../../src/components/global/Switch.vue) |
| Texto longo (observação, nota, mensagem) | [AppTextarea](../../src/components/global/AppTextarea.vue) |

Antes de criar um campo novo, procure o componente em `src/components/global`
e em [Componentes compartilhados](../componentes-compartilhados.md). Se
nenhum servir, estenda o componente existente com uma prop em vez de escrever
estilo local.

## Código de verificação (VerificationCodeInput)

Seis casas numéricas com `v-model` de string, preservando zeros iniciais. Reutiliza
`FormInput` com raio `--ds-radius-md` (12px), gap `--ds-space-2` (8px), foco e bordas
do DS. As seis casas ficam centralizadas na largura disponível, mantendo o rótulo
alinhado à esquerda. A grade se ajusta ao celular sem rolagem horizontal; fonte de 22px evita o
zoom de foco do iOS. O primeiro campo aceita `autocomplete="one-time-code"`.

Digitação avança e seleciona a próxima casa. Colar código completo preenche as
seis; espaços/letras/traços são descartados. Backspace e Delete permitem corrigir
sem deslocar os dígitos restantes, e setas/Home/End navegam entre as casas.
Não envia o formulário automaticamente. O grupo e cada casa possuem rótulo;
erro aparece uma única vez abaixo, associado aos seis campos com `aria-describedby`.
Props: `modelValue`, `label`, `name`, `error`, `required`, `disabled`. Eventos:
`update:modelValue` e `input` (string). Não duplicar seis inputs nas telas.

## Campo de texto (FormInput)

| Propriedade | Valor |
| --- | --- |
| Rótulo | 14px (`0.875rem`), peso 500, 8px acima do campo |
| Altura | 44px (`--ds-control-height`), padding horizontal `1rem` |
| Fonte do valor | 16px (`1rem`), o que também evita o zoom do iOS. No toque vale para todo campo: [Controles](controles.md#letra-no-celular) |
| Raio | 10px = `--ds-radius-control` |
| Borda | `1px solid #E2E8F0` = `--ds-border-control` (hover `--ds-border-control-hover`) |
| Fundo | branco |
| Espaço abaixo do grupo | 20px (`1.25rem`) |

### Estados

| Estado | Tratamento |
| --- | --- |
| Default / preenchido | Borda `#E2E8F0`, fundo branco. |
| Focus | Borda `--azul-principal` + halo `0 0 0 3px rgba(59, 130, 246, 0.3)` (`--ds-ring`). |
| Disabled | Fundo `#F1F5F9`, texto `#94A3B8`, `cursor: not-allowed`; `disabledHelp` explica o motivo. |
| Error | Borda `#EF4444`; em foco, halo `rgba(239, 68, 68, 0.2)` (`--ds-ring-danger`); mensagem 12px peso 500 em `#EF4444`, 6px abaixo. |
| Obrigatório | Asterisco `#EF4444` após o rótulo (`required`). |

A mensagem de erro explica como corrigir ("Informe um telefone com DDD e 9
dígitos"). Limpe o erro quando o usuário voltar a editar o campo.

## Textos longos (textarea)

Observações, anotações, descrições e mensagens usam textarea com o visual do
FormInput e **crescem sozinhas** conforme o texto:

- `resize: none`: o usuário nunca redimensiona o campo manualmente.
- Altura inicial de 3 linhas; ao digitar ou colar, a altura acompanha o
  conteúdo (`field-sizing: content` com fallback em JS:
  `el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'`).
- Limite de altura de cerca de 240px; depois disso, rola dentro do campo.
- Ajuste a altura também ao carregar um valor existente (edição).

### AppTextarea

[AppTextarea](../../src/components/global/AppTextarea.vue) é o textarea compartilhado:
`.ds-control` (mesma borda, foco e erro do FormInput), `resize: none` e altura
automática de `rows` (padrão 3) até `maxRows` (padrão 10, cerca de 240px), rolando depois disso.

| Prop | Uso |
| --- | --- |
| `v-model` | Texto |
| `label`, `placeholder`, `ariaLabel` | Rótulo visível ou lido pelo leitor de tela |
| `rows`, `maxRows`, `maxlength` | Altura inicial, altura máxima em linhas e limite |
| `error` | Mensagem do campo (borda vermelha e texto com `role="alert"`) |
| `bare` | Sem borda e fundo, para ficar dentro de outra caixa (barra de digitação do chat) |
| `inputAttrs` | Atributos extras do `<textarea>` (`enterkeyhint`, `aria-*`) |

Repassa `keydown`, `paste`, `focus` e `blur`; expõe `focus()` e `resize()`. Usado nas
notas internas, legenda de anexo, nova conversa e respostas rápidas do
[chat](../chat-whatsapp.md). Telas antigas como
[ProcedureForm](../../src/views/pages/procedimentos/ProcedureForm.vue) e
[AppointmentDetailsModal](../../src/components/pages/dashboard/AppointmentDetailsModal.vue)
ainda fazem o crescimento localmente; migre para o AppTextarea quando mexer nelas.
Algumas telas ainda têm `resize: vertical` e ficam fora do padrão até serem ajustadas.

## Select (StyledSelect)

O botão do select é um `.ds-control` (44px, borda `--ds-border-control`, raio 10px,
foco com `--ds-ring`, erro com `--ds-border-danger`), igual ao `FormInput`. A lista
abre com borda `#E2E8F0`, raio 12px, sombra `0 10px 24px rgba(15, 23, 42, 0.12)` e
itens com raio 8px. `SearchableSelect`, `StyledMultiSelect` e `AppDateRangePicker`
usam o mesmo visual. As listas de `StyledSelect` e `StyledMultiSelect` usam
`z-index: 50000` para abrir acima do `SideDrawer` (7000) e dos modais; uma lista com
`z-index` menor abre escondida atrás do painel.

A prop `error` aceita texto (mostra a mensagem sob o campo e a borda vermelha) ou
`true` (só a borda). Vazio (`''`) ou `false` não mostra erro. O tipo da prop é
`[String, Boolean]` nessa ordem: com `Boolean` primeiro o Vue converte `''` em `true`
e o campo ficava vermelho sem erro (`tests/consent-styled-select-error.spec.js`).

## Checkbox (FormInput)

Caixa de 20px (`1.25rem`), borda 2px `#E2E8F0`, raio 6px. No hover, a borda
fica azul. Marcado: fundo e borda `--azul-principal`, e o check entra com
`scale-in` em mola (200ms). Desabilitado: fundo `#F1F5F9`. Texto 14px peso
500 `#334155`.

## Switch

Trilho de 56×32px, `#CBD5E1` desligado e `--azul-principal` ligado.
Polegar branco de 24px com sombra leve, deslizando 24px em 200ms. Rótulo 14px
`#334155`, alinhado ao topo em textos de várias linhas.
