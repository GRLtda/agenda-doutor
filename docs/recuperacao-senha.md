# Recuperação de senha por e-mail

API e configuração: [serviço transacional Resend](../../api-agendadoutor/docs/EMAIL.md).
Login social: [LOGIN_SOCIAL.md](auth/LOGIN_SOCIAL.md).

## Login

`LoginView.vue` usa FormInput, PasswordInput, AppButton, AuthHeader e AuthBanner.
O código utiliza `VerificationCodeInput`, compartilhado com o perfil: seis casas
numéricas, avanço automático, colagem do código inteiro, preenchimento automático
e correção com Backspace/setas. Erros são associados ao grupo e aos seis campos;
o envio continua dependendo do botão de salvar. Esqueci minha senha pede
o e-mail da conta. A mensagem de solicitação é condicional, sem revelar se a
conta existe; orienta conferir o spam. O código expira em 15 minutos.

`api/auth.js` envia `{ email }` para `/auth/forgot-password` e
`{ email, token, newPassword }` para `/auth/reset-password`. O caminho final
segue o baseURL V1 existente. Não usar telefone nem redefinir só pelo código.

Erros de e-mail, código e senha aparecem nos campos. Falhas de conexão e envio
indisponível aparecem no formulário; o e-mail e a senha digitados são preservados
para correção. Envios em andamento bloqueiam clique duplo. Limite de pedidos
mostra contagem regressiva para nova tentativa. Após sucesso, limpa código e
senha e volta ao login com o e-mail preenchido, sem login automático.

## Perfil → Segurança

O e-mail vem da conta autenticada, sem campo para selecionar outro destinatário.
Reenvio mantém o cooldown existente de 30 segundos. O código também vai junto
do e-mail da conta ao salvar a senha.

- **Primeira senha de conta Google:** mantém sessão/vínculo e atualiza o perfil
  para remover a pendência de senha.
- **Redefinição de senha existente:** backend revoga sessões anteriores e o
  frontend encerra a sessão local, voltando ao login. A tela avisa isso antes.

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
