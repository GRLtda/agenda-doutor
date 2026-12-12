# Verificação em duas etapas (2FA) — frontend

Contrato da API, segurança e erros: [api-agendadoutor/docs/auth/TWO_FACTOR.md](../../../api-agendadoutor/docs/auth/TWO_FACTOR.md).
Testes: `npm run test:twofactor`.

> Visual no padrão do cartão de chaves de acesso (tile + badge, corpo progressivo, banners,
> reforço de identidade). Textos de erro são contrato.

## Peças

| Arquivo | Função |
|---|---|
| `src/api/twofactor.js` | Chamadas à API (`/v2/auth/2fa/*`) |
| `src/composables/useTwoFactor.js` | Catálogo de erros + reforço pelo app/código de recuperação |
| `src/components/profile/TwoFactorManager.vue` | Cartão "Verificação em duas etapas" (ativação, gerenciamento, dispositivos confiáveis) |
| `src/components/profile/StepUpPanel.vue` | Painel de confirmação de identidade compartilhado (níveis `base`/`strong`) |
| `src/stores/auth.js` | `twoFactor` (do `/me`) e o desafio no login |

## Cartão no Perfil → Segurança (`TwoFactorManager`)

Mesma anatomia das chaves de acesso:

- **Repouso**: badge **Ativa/Desativada** + botão "Configurar"/"Gerenciar"; estado de
  **recuperação em andamento** mostra banner crítico com a data e o botão **Cancelar recuperação**.
- **Ativação em etapas**: reforço de identidade (painel) → **QR + chave manual** (Google
  Authenticator/Authy/1Password) → **código de confirmação** → **códigos de recuperação** exibidos
  uma única vez (copiar/baixar `.txt` + "guardei meus códigos" obrigatório para concluir).
- **Gerenciar (ativa)**: regerar códigos, desativar e **dispositivos confiáveis** (lista com
  "confiado desde/até" e **Remover confiança**) — todos com reforço; erros inline.
- **Reforço por nível**: com a 2FA ativa, o painel pede **TOTP, passkey ou código de recuperação**
  (`strong` — senha não basta); sem 2FA ativa, senha/passkey/Google como hoje (`base`).

## Login (desafio adaptativo)

- `loginV2` pode responder **`two_factor_required`** + `challenge_token` (a senha passou; o risco
  decidiu que o código é exigido). `LoginView` abre a etapa **Verificação em duas etapas**:
  código do app + "Confiar neste dispositivo por 30 dias" + link "Não consigo gerar um código agora".
- Os códigos de seis dígitos usam `VerificationCodeInput`, com casas centralizadas também
  no reforço de identidade. A opção de confiar no dispositivo usa o checkbox compartilhado
  `FormInput`, acionável pelo texto, pela caixa e pelo teclado no login e no retorno do Google.
- Código certo → `POST /2fa/verify` → sessão (mesmos tokens) → painel; código errado → erro no
  campo; desafio expirado → volta ao login com aviso.
- **Recuperação**: link abre o fluxo por e-mail (código de 6 dígitos) → **janela de 72 h**
  (tela de "recuperação em andamento" com data e botão "Entrar agora" — durante a janela o
  desafio fica suspenso até a 2FA desativar ou alguém cancelar no perfil).
- **Google** (`OAuthCallbackView`): o exchange pode responder `two_factor_required` — a tela de
  retorno mostra o mesmo desafio inline antes de abrir a sessão.
- **Passkey**: nunca desafia (2 fatores já garantidos pela biometria com UV).

## Painel de reforço (`StepUpPanel`)

Componente único usado por **2FA, chaves de acesso, experiências conectadas e troca de e-mail**:

- Props: `level` (`base`/`strong`), `hasPassword`, `hasPasskeys`, `hasTwoFactor`, `providerId`,
  `providerName`, `actionLabel`, `returnTo`.
- Eventos: `confirmed` (reforço criado), `cancelled`, `confirm-provider` (o chamador redireciona
  ao Google e guarda a ação pendente no `sessionStorage`, como já fazia).
- Mostra as opções na conveniência da conta: TOTP (primário quando 2FA ativa), passkey (biometria
  inline), código de recuperação (link discreto), senha (nível base) e provedor (nível base).
- Erros de campo no campo; falhas gerais sobem ao cartão chamador (nunca toast).

## Contrato do `/me` usado pela UI

```js
authStore.user = {
  hasPassword, securityAlerts, identities, passkeys,
  twoFactor: { enabled: true, recoveryPending: { active: false, ends_at? } },
}
```

O getter reativo `authStore.twoFactor` é exposto pela store, com default seguro.
O cartão consulta `/2fa/status` ao abrir e atualiza o estado da conta; após ativar,
desativar ou cancelar a recuperação, atualiza também o perfil por `fetchUser()`.
Assim, o estado ativo e o reforço forte usados nas demais ações de segurança
refletem a resposta da API, inclusive após recarregar a página.

## Armazenamento do navegador

O token de dispositivo confiável fica em **cookie httpOnly do host da API** (não no
localStorage). Nada de secret/código no frontend além do que as telas mostram em uma única vez.
