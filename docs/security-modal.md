# Modal de segurança (`SecurityModal`)

Modal único e centralizado dos fluxos sensíveis do Perfil → Segurança: **ativar/regerar a
verificação em duas etapas**, **criar chave de acesso** e **definir/redefinir senha**. Nenhum
fluxo tem tamanho, borda ou animação próprios: tudo vem de
[`src/components/global/SecurityModal.vue`](../src/components/global/SecurityModal.vue).
Não substitui o `StepDrawer` (sidebars) nem as telas de login, que seguem como páginas.

## Visual

- Horizontal, 960×580 (limitado à tela), raio de modal do Design System (`--ds-radius-xl`, 18px), **tudo branco** — sem vidro, neon, bolhas
  pulsando nem fundos coloridos.
- Painel esquerdo (300px): grade de pontos em `--azul-principal`, 12 pontinhos cintilando em
  torno do ícone do fluxo (escudo, digital ou cadeado) e uma frase de contexto por fluxo.
- Coluna direita: título + subtítulo + X, **barras de etapa** (azul atual, verde concluída,
  cinza futura), corpo, rodapé (Cancelar/Voltar à esquerda, ação à direita; `footer-middle`).
- Empilha acima das sidebars (`z-index: 7100`, o `SideDrawer` usa 7000–7010), então abre sobre o perfil.
- Ao concluir (`done`): o ícone faz um "assentar" suave (escala 0,9 → 1,06 → 1) e o escudo
  desenha o check. `prefers-reduced-motion` desliga as animações.
- Até 768px: sem o painel esquerdo, abre como folha na base da tela.

## Contrato

| Prop | Uso |
|---|---|
| `open`, `flow` (`twofactor`/`passkey`/`password`) | Abertura e ilustração |
| `title`, `subtitle`, `steps`, `step`, `done` | Cabeçalho e barras (1 etapa esconde as barras) |
| `busy` | Botão principal em carregamento; bloqueia X, Esc, clique fora e Voltar |
| `error`, `errorTitle`, `errorTone` (`error`/`warning`) | Faixa de falha geral acima do rodapé (nunca toast) |
| `backLabel`, `nextLabel`, `nextDisabled`, `hideBack`, `hideNext` | Rodapé |

Eventos: `close`, `back`, `next`. Slots: padrão e `footer-middle`. O foco inicial vai para o
primeiro elemento com `data-sm-autofocus` (ou o primeiro campo/botão do corpo); Tab fica preso
no modal, Esc fecha (se não ocupado) e o foco volta ao elemento anterior ao fechar.

## Regras de uso

- Erro de **campo** (código errado, nome inválido, senha fraca) fica no próprio campo; só
  falha geral vai para a faixa do modal. Texto sempre em português e sem termo técnico.
- A identidade é confirmada pelo `StepUpPanel` com `embedded`: o modal chama
  `stepUpRef.submit()` no botão principal e ouve `confirmed` / `failed` / `busy`.
- Em testes, **não** use o stub de `teleport` do VTU (ele remonta o corpo ao mudar as props):
  monte com `attachTo: document.body` e consulte por `new DOMWrapper(document.body)`.

## Aba Segurança do perfil

A aba (`ProfileView` → Segurança) monta, de cima para baixo: `SecurityOverview`, `TwoFactorManager`,
`PasskeysManager` e o cartão de senha. Todos usam as mesmas peças, sem criar CSS de cartão próprio:

| Peça | Papel |
|---|---|
| `SecurityOverview` | Escudo, mensagem do estado e medidor "N de M proteções ativas". Conta senha, 2FA e chaves de acesso (esta só se o recurso existir no ambiente). Botão do slot `action` leva à próxima proteção pendente. |
| `SecurityCard` | Cartão branco com o **mesmo contorno do `content-card`** das outras abas (Informações pessoais): 1px `--ds-border`, raio `--ds-radius-md` (12px), sem sombra. Slots `badge`, `actions` e corpo. O `SecurityOverview` usa o mesmo contorno. |
| `SecurityActionBlock` | Bloco de ação sensível (ícone, título, descrição, botão, lista de riscos e slot extra). Tela Gerenciar da 2FA. |
| `SecurityRow` | Linha cinza clara para chave de acesso, dispositivo confiável e opções de gerenciar. |
| `StatusPill` | Selo (Ativa, Recomendado, Sincronizada...). |
| `FormAlert` (`borderless`) | Avisos, erros e a recuperação em andamento. |
| `AppButton` | Todos os botões (`primary`, `default`, `ghost`, `dangerous`). |

Celular (até 768px): o resumo empilha e centraliza, as ações do cartão ocupam a largura toda com
44px de altura e as linhas quebram selo e ações. Prévia com dados fictícios:
`npm run dev:oauth-preview` e abrir `/security.html` (`?estado=pendente` mostra o incompleto; `?estado=gerenciar` mostra o modal Gerenciar da 2FA (`&tela=regenerate` ou `&tela=disable` abrem as outras telas)).

## Telas que usam

| Fluxo | Arquivo | Etapas |
|---|---|---|
| 2FA (ativar, regerar códigos) | `TwoFactorManager.vue` | 5 / 2 — ver [TWO_FACTOR](auth/TWO_FACTOR.md) |
| Chave de acesso (criar) | `PasskeysManager.vue` | 3 — ver [PASSKEYS](auth/PASSKEYS.md) |
| Senha (definir/redefinir) | `ProfileView.vue` | 4 — ver [Recuperação de senha](recuperacao-senha.md) |

## Testes

```powershell
npm run test:security-modal
npm run test:twofactor
npm run test:webauthn
npm run test:auth
npm run test:design-system
npm run build
```
