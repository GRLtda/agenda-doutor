# Verificação em duas etapas (2FA) — frontend

Contrato da API, segurança e erros: [api-clinic/docs/auth/TWO_FACTOR.md](../../../api-clinic/docs/auth/TWO_FACTOR.md).
Testes: `npm run test:twofactor`.

> Visual no padrão do cartão de chaves de acesso (tile + badge, corpo progressivo, banners,
> reforço de identidade). Textos de erro são contrato.

## Peças

| Arquivo | Função |
|---|---|
| `src/api/twofactor.js` | Chamadas à API (`/v2/auth/2fa/*`) |
| `src/composables/useTwoFactor.js` | Catálogo de erros + reforço pelo app/código de recuperação |
| `src/components/profile/TwoFactorManager.vue` | Cartão "Verificação em duas etapas" (ativação, gerenciamento, dispositivos confiáveis) |
| `src/components/profile/StepUpPanel.vue` | Painel de confirmação de identidade compartilhado (níveis `base`/`strong`). **Dois modelos:** inline (padrão: cabeçalho, código, botões e alternativas) e `embedded` dentro do `SecurityModal` (sem cabeçalho nem botões próprios; o rodapé do modal chama `submit()`) |
| `src/components/profile/SecurityActionBlock.vue` | Bloco de ação sensível: ícone, título, descrição, botão, lista de riscos (`danger` em vermelho) e slot para o painel inline |
| `src/components/global/SecurityModal.vue` | Modal único dos fluxos de segurança — ver [Modal de segurança](../security-modal.md) |
| `src/stores/auth.js` | `twoFactor` (do `/me`) e o desafio no login |

## Cartão no Perfil → Segurança (`TwoFactorManager`)

Mesma anatomia das chaves de acesso:

- **Repouso**: badge **Ativa/Desativada** + botão "Configurar"/"Gerenciar"; estado de
  **recuperação em andamento** mostra banner crítico com a data e o botão **Cancelar recuperação**.
- **Ativação em etapas, no `SecurityModal`** (`flow="twofactor"`, 5 etapas): reforço de identidade
  (painel embutido) → **QR + chave manual** (Google Authenticator/Authy/1Password) → **código de
  confirmação** → **códigos de recuperação** exibidos uma única vez (copiar/baixar `.txt` +
  "guardei meus códigos" obrigatório para concluir) → **"Agora você está mais protegido"**.
  **Regerar códigos** usa o mesmo modal em 2 etapas (identidade → códigos). Código errado fica no
  campo; falha de conexão, limite de tentativas e erros do reforço aparecem na faixa do modal e a
  etapa é mantida. Enquanto há chamada em andamento, e na etapa dos códigos sem o aceite, o modal
  não fecha.
- **Gerenciar (ativa)**: "Gerenciar" abre o `SecurityModal` (flow `twofactor`, sem barras de etapa).
  O cartão em repouso não lista as ações. O modal tem três telas (estado `manageView`):
  - **Início — Dispositivos confiáveis**: lista com "confiado desde/até" e **Remover confiança**
    (a confirmação aparece como nota). No rodapé: **Fechar** à esquerda e, à direita, **Gerar
    novos códigos** e **Desativar verificação** (no celular os rótulos encurtam e os dois botões
    ficam numa linha acima de Fechar).
  - **Gerar novos códigos de recuperação**: só o `SecurityActionBlock` com os riscos e o botão
    que abre o fluxo de 2 etapas (identidade → códigos). **Voltar** retorna ao Início; o Voltar
    da primeira etapa do fluxo retorna a esta tela.
  - **Desativar a verificação**: só o bloco vermelho com os riscos à vista; "Desativar
    verificação" abre o `StepUpPanel` inline no bloco (reforço `strong`). Só após o código a 2FA
    é desativada e o modal fecha, com a mensagem de sucesso no cartão. **Voltar** retorna ao Início.
  Falhas (reforço, desativar, remover confiança) aparecem na faixa do modal. O corpo rola dentro
  do modal e, no celular, ele vira folha. **Fora do escopo:** trocar o aplicativo autenticador —
  não há rota na API; hoje é desativar e ativar de novo.
- **Reforço por nível**: com a 2FA ativa, o painel pede **TOTP, passkey ou código de recuperação**
  (`strong` — senha não basta); sem 2FA ativa, senha/passkey/Google como hoje (`base`).

## Login (desafio adaptativo)

- `loginV2` pode responder **`two_factor_required`** + `challenge_token` (a senha passou; o risco
  decidiu que o código é exigido). `LoginView` abre a etapa **Verificação em duas etapas**:
  (`TwoFactorChallenge.vue`, o mesmo do retorno do Google) código do app + "Confiar neste dispositivo por 30 dias" + link "Não consigo gerar um código agora".
- Os códigos de seis dígitos usam `VerificationCodeInput`, com casas centralizadas também
  no reforço de identidade. A opção de confiar no dispositivo usa o checkbox compartilhado
  `FormInput`, acionável pelo texto, pela caixa e pelo teclado no login e no retorno do Google.
- Código certo → `POST /2fa/verify` → sessão (mesmos tokens) → painel; código errado → erro no
  campo; desafio expirado → volta ao login com aviso.
- **Recuperação**: link abre o fluxo por e-mail (código de 6 dígitos) → **janela de 72 h**
  (tela de "recuperação em andamento" com data e botão "Entrar agora" — durante a janela o
  desafio fica suspenso até a 2FA desativar ou alguém cancelar no perfil).
- **Código de recuperação**: "Usar código de recuperação" troca o campo de seis dígitos pelo do código guardado.
- **Saídas**: "Não consigo gerar um código" e voltar ao login existem também no Google. O e-mail de recuperação pode ser
  reenviado, até 3 vezes.
- **Confiar no dispositivo** funciona com ou sem `VITE_AUTH_COOKIES`: a chamada envia credenciais (`trustCredentials`), e a
  API precisa listar a origem do app no CORS com credenciais.
- **Google** (`OAuthCallbackView`): o exchange pode responder `two_factor_required` — a tela de
  retorno mostra o mesmo desafio inline antes de abrir a sessão.
- **Passkey**: nunca desafia (2 fatores já garantidos pela biometria com UV).

## Painel de reforço (`StepUpPanel`)

Componente único usado por **2FA, chaves de acesso, experiências conectadas e troca de e-mail**:

- Props: `level` (`base`/`strong`), `hasPassword`, `hasPasskeys`, `hasTwoFactor`, `providerId`,
  `providerName`, `actionLabel`, `returnTo`.
- Eventos: `confirmed` (reforço criado), `cancelled`, `failed` (falha geral, com a mensagem pronta), `confirm-provider` (o chamador redireciona
  ao Google e guarda a ação pendente no `sessionStorage`, como já fazia).
- **Modelo inline** (padrão): fundo suave sem contorno, ícone e texto na lateral, caixas do código
  centralizadas, **Cancelar** e **Confirmar** lado a lado e, abaixo, o contêiner azul "Sem acesso
  ao app?" com **Código de recuperação** e **Chave de acesso** lado a lado (empilham no celular).
  Com `embedded` (modal) some o cabeçalho e os botões; as alternativas continuam.
- Mostra as opções na conveniência da conta: TOTP (primário quando 2FA ativa), passkey (biometria
  inline), código de recuperação, senha (nível base) e provedor (nível base).
- Uma falha geral (conexão, limite, conta bloqueada) emite `failed` e `cancelled`, sem exceção solta.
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

Teste do desafio: `tests/twofactor-challenge.spec.js`.
