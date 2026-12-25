# Recuperação de senha por e-mail

API e configuração: [serviço transacional Resend](../../api-clinic/docs/EMAIL.md).
Login social: [LOGIN_SOCIAL.md](auth/LOGIN_SOCIAL.md).

## Login

`LoginView.vue` usa FormInput, PasswordInput, AppButton, AuthHeader e AuthBanner.
O código utiliza `VerificationCodeInput`, compartilhado com o perfil: seis casas
numéricas, avanço automático, colagem do código inteiro, preenchimento automático
e correção com Backspace/setas. As casas ficam centralizadas no espaço disponível.
Erros são associados ao grupo e aos seis campos;
o envio continua dependendo do botão de salvar. Esqueci minha senha pede
o e-mail da conta. A mensagem de solicitação é condicional, sem revelar se a
conta existe; orienta conferir o spam. O código expira em 15 minutos.

**Etapas progressivas**: `esqueci` (só o e-mail) → `reset-code` (só o código de
6 dígitos, com "Continuar" e "Tentar novamente") → `reset-password` (só a nova
senha, com o aviso de que as sessões ativas serão encerradas) → volta ao login
com o e-mail preenchido, sem login automático. Código errado/expirado (400 da
API) devolve à etapa do código, com a mensagem no campo; a senha digitada é
preservada para correção. Código incompleto não avança de etapa.

`api/auth.js` envia `{ email }` para `/v2/auth/forgot-password` e
`{ email, token, newPassword }` para `/v2/auth/reset-password`. Cadastro,
convite, campanha e edição do perfil (`PUT /v2/auth/me`) também usam a v2.
Não usar telefone nem redefinir só pelo código.

Erros de e-mail, código e senha aparecem nos campos. Falhas de conexão e envio
indisponível aparecem no formulário; o e-mail e a senha digitados são preservados
para correção. Envios em andamento bloqueiam clique duplo. Limite de pedidos
mostra contagem regressiva para nova tentativa.

## Perfil → Segurança

O cartão fica em repouso e o fluxo roda no `SecurityModal` (`flow="password"`, 4 etapas;
ver [Modal de segurança](security-modal.md)): uma coisa por vez.

- **Repouso**: nenhum campo exposto — cabeçalho com o botão "Definir/Redefinir
  senha" e uma linha com o e-mail de destino do código (contas Google sem senha
  continuam vendo o aviso "Sua conta foi criada com o Google").
- **Etapa 1 — e-mail**: mostra o destino. O código só é enviado ao tocar em
  "Enviar código" (respeita o cooldown).
- **Etapa 2 — código**: só o `VerificationCodeInput`, com "Continuar" (valida 6
  dígitos antes de avançar), "Voltar" e link "Reenviar" com contagem regressiva.
- **Etapa 3 — nova senha**: `PasswordInput` com requisitos + aviso de encerramento
  de sessões (quando a conta já tinha senha) + "Salvar"/"Definir" e "Voltar".
- **Etapa 4 — "Agora você está mais protegido"**. Erro de código na API devolve à
  etapa 2, no campo, preservando a senha digitada; falha de envio/conexão/limite
  aparece na faixa do modal e a etapa é mantida. O modal não fecha durante envio.

O e-mail vem da conta autenticada, sem campo para selecionar outro destinatário.
Reenvio mantém o cooldown existente de 30/60 segundos. O código também vai junto
do e-mail da conta ao salvar a senha.

- **Primeira senha de conta Google:** mantém sessão/vínculo e atualiza o perfil
  para remover a pendência de senha; ao concluir, o cartão volta ao repouso com o
  banner de sucesso.
- **Redefinição de senha existente:** backend revoga sessões anteriores e o
  frontend encerra a sessão local, voltando ao login. A tela avisa isso antes,
  na etapa da senha.

Avisos de vínculo/desvínculo do Google e de senha agora são enviados por e-mail,
além da notificação interna/push. Os alertas financeiros por WhatsApp do perfil
continuam funcionando no canal original.

## Erros e configuração

`authStore` lê o envelope `error.message` retornado pela API e não registra o
objeto Axios de falhas de recuperação (ele pode conter senha/código no body).
O interceptor também captura somente um erro sanitizado no Sentry, sem o objeto
Axios. `EMAIL_UNAVAILABLE` não ativa o estado global de API fora do ar; falhas
reais de rede/servidor continuam usando o comportamento de indisponibilidade.
Sem configuração de envio, o usuário recebe orientação de indisponibilidade;
não apresentamos confirmação afirmando que um e-mail foi enviado.

Nenhuma chave ou segredo pertence ao frontend. A ativação depende do ambiente
da API, remetente verificado e conta Resend; ainda precisa de teste real de entrega.

## Verificação

```powershell
npm run test:auth
npm run test:oauth
npm run build
```

`tests/auth-access-recovery.spec.js` cobre recuperação e perfil, identidade no
pedido, validação, indisponibilidade, erro de código, clique duplo, primeira
senha e saída da sessão após redefinição. Não envia e-mails reais.

Prévia do componente sem API: com `npm run dev`, abra
`/tests/fixtures/verification-code-preview.html`. Os testes específicos de
digitação, colagem, foco e acessibilidade estão em `auth-access-code-input.spec.js`.

## Regra de senha

A mesma no cadastro, na redefinição e na conta criada pelo Google: 8 a 128 caracteres, sem senha comum e diferente do
e-mail. Definida na [API](../../api-clinic/docs/EMAIL.md#regra-de-senha) e repetida em `src/utils/passwordPolicy.js`.
