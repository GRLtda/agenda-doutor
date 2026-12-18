# Chaves de acesso (Passkey) — frontend

Contrato da API, segurança e erros: [api-agendadoutor/docs/auth/WEBAUTHN_PASSKEYS.md](../../../api-agendadoutor/docs/auth/WEBAUTHN_PASSKEYS.md).
Testes: `npm run test:webauthn`.

> Visual com os tokens do Design System (`--ds-*`, light e dark). Textos de erro e atributos de
> teste são contrato e não mudam com o estilo.

## Peças

| Arquivo | Função |
|---|---|
| `src/api/webauthn.js` | Chamadas à API (`/v2/auth/webauthn/*`) |
| `src/composables/usePasskeys.js` | Disponibilidade (status + navegador), cerimônias, catálogo de mensagens e `parsePasskeyApiError` |
| `src/components/auth/PasskeyLoginSection.vue` | Botão "Entrar com chave de acesso" na tela de login |
| `src/components/profile/PasskeysManager.vue` | Cartão "Chaves de acesso" na aba Segurança do perfil |
| `src/stores/auth.js` | `passkeys` (lista do `/me`) |

## Tela de login (`LoginView.vue`)

`PasskeyLoginSection` fica **abaixo do bloco de provedores externos** (depois do Google, no
mesmo grupo de botões):

- **Visível** só quando `GET /webauthn/status` devolve `enabled: true` **e** o navegador suporta
  WebAuthn (`browserSupportsWebAuthn()` de `@simplewebauthn/browser`). Caso contrário, some — o
  login por e-mail/senha segue normal, sem poluir a tela.
- Cerimônia na própria página: `POST /login/options` → o navegador/messenger do dispositivo pede
  biometria/rosto/PIN → `POST /login/verify` → `authStore.loginWithTokens(tokens)` → emite
  `success`; a tela decide o destino (link protegido `?redirect=` ou painel), igual ao login por
  senha.
- **Estados:** padrão, hover, foco visível, pressionado, carregando ("Confirmando no dispositivo...",
  `aria-busy`, bloqueia clique duplo) e desabilitado enquanto o formulário envia. Altura e raio do
  `AppButton lg`/`SocialLoginButton`, toque de 44px+ no celular, `prefers-reduced-motion` respeitado.
- **Erros inline** (`role="alert"`, tom de erro, ícone), nunca toast: cancelamento no dispositivo,
  chave não reconhecida, recurso instável etc. Cada falha termina com uma saída (tentar de novo ou
  usar e-mail/senha).

## Perfil → Segurança (`PasskeysManager.vue`)

Cartão entre "Autenticação em duas etapas" e "Definir/Redefinir senha":

- **Lista:** nome (editável), selo **Sincronizada** (passkey com backup na nuvem do messenger) ou
  **Neste dispositivo**, "Desde dd/mm/aaaa" e último uso. Estado vazio com `AppEmptyState`;
  skeleton durante o carregamento.
- **Adicionar:** abre o `SecurityModal` (`flow="passkey"`, 3 etapas — ver
  [Modal de segurança](../security-modal.md)): **identidade** (painel embutido, ver abaixo) →
  **nome opcional + cerimônia** (`POST /register/options` → navegador → `POST /register/verify`;
  a biometria só é pedida ao tocar em "Criar chave de acesso") → **"Agora você está mais
  protegido"** e, ao concluir, aviso verde no cartão. O nome escolhido (2–60 caracteres, erro no
  campo) é aplicado logo depois com o endpoint de renomear; se só essa troca falhar, a chave existe
  e o cartão avisa para usar "Renomear". Cancelar no dispositivo vira aviso âmbar dentro do modal e
  permite tentar de novo; `reauth_required` volta à etapa de identidade. Limite de 10 chaves por
  conta (faixa de erro no modal).
- **Renomear:** inline na própria linha (2–60 caracteres; erro no campo, sem toast).
- **Remover:** confirmação de identidade → `DELETE /credentials/:id` → aviso verde. A API nunca
  deixa a conta sem método de acesso (`last_login_method`).
- **Confirmação de identidade** (como conectar/desconectar o Google), em ordem de prioridade:
  1. **Pela própria chave** (usuário já tem passkey): `passkeyReauth()` — biometria, sem sair da tela.
  2. **Pela senha** (usuário com senha): formulário inline; erro de senha no campo.
  3. **Pelo provedor conectado** (conta sem senha e sem chave): redireciona ao Google com
     `intent: 'reauth'` e retoma a ação ao voltar (`sessionStorage`: `passkey_pending_action` +
     `oauth_result`, resultado escrito pelo retorno em `/auth/callback`; válido por 5 minutos).
     Ao voltar, o modal reabre direto na etapa de criação e já inicia a cerimônia.
  A remoção continua usando o mesmo painel de reforço, em linha na lista.
- Quando a 2FA está ativa e também existe chave de acesso, o reforço oferece a
  chave como alternativa explícita às seis casas do código do autenticador.
- Se a API pedir confirmação recente (`reauth_required`) durante a ação, o painel reabre em vez de
  falhar. Navegador sem suporte mostra o cartão com aviso informativo (sem botão de adicionar).
- Todo erro fica no cartão (`role="alert"`); sucesso também (`role="status"`). Sem termos técnicos.

## Aba "Experiências conectadas" (`ConnectedExperiences.vue`)

- **Última forma de entrar** agora considera chaves: o bloqueio "Definir senha" só aparece sem
  senha, sem passkey e com uma única identidade de provedor.
- **Confirmação de identidade** para conectar/desconectar o Google ganhou a opção da chave de
  acesso (usuário sem senha): botão "Confirmar com a chave de acesso" executa a biometria inline,
  sem redirecionar; sem passkey segue o fluxo pelo provedor.

## Mensagens de erro

`PASSKEY_ERROR_MESSAGES` em `usePasskeys.js` espelha o catálogo do backend
(`GET /v2/auth/webauthn/errors`); ações sugeridas em `PASSKEY_ERROR_ACTIONS`. Exceções do
navegador/messenger são traduzidas por `errorFromBrowserException`: cancelamento
(`NotAllowedError`/`AbortError` → "cancelada no dispositivo"), chave já cadastrada
(`InvalidStateError`), navegador sem suporte (`NotSupportedError`) e rede (`network`). O teste
`webauthn-login.spec.js` garante que todos os códigos do backend têm mensagem sem termos técnicos.

## Contrato do `/me` usado pela UI

```js
authStore.user = {
  hasPassword: false,
  securityAlerts: [{ code: 'no_password' }],
  identities: [{ provider: 'google', email, linkedAt, lastLoginAt }],
  passkeys: [{ id, name, createdAt, lastUsedAt, deviceType, backedUp, transports }],
}
```

Getters: `authStore.passkeys` (lista do cartão) além dos existentes. Depois de adicionar, renomear
ou remover, chame `authStore.fetchUser()` (o cartão já faz).

## Adicionar um dispositivo/navegador novo

Nada a configurar: o usuário cadastra a chave a partir do novo dispositivo em *Perfil → Segurança*.
Chaves sincronizadas (iCloud/Google) entram sozinhas na lista do login.

## Armazenamento do navegador

`sessionStorage`: `passkey_pending_action` (ação retomada após a confirmação pelo provedor) e leitura
de `oauth_result` (escrito pelo retorno do OAuth). Nenhuma chave, token ou credencial fica no navegador.
