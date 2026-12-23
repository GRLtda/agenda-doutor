# Onboarding: criação da clínica e escolha do plano (visual)

Interface do fluxo `/onboarding/clinic` (`ClinicWizardView.vue`). A regra de acesso,
teste gratuito, campanha e retorno do checkout está em
[Onboarding, teste gratuito e assinatura](onboarding-assinatura-e-trial.md). Este documento
descreve a apresentação. **Nenhum contrato de API e nenhuma lógica da Stripe mudaram**:
as mesmas chamadas (`createClinic`, `updateClinicDetails`, `uploadLogo`,
`createCheckoutSession`) são usadas com os mesmos payloads.

## Etapas e componentes

| Etapa | Componente | O que mostra |
| --- | --- | --- |
| 1 Dados | `steps/StepCreateClinic.vue` | Seções numeradas **Identidade** (foto opcional, nome, responsável, CNPJ) e **Endereço** (CEP preenche o restante). |
| 2 Horário | `steps/StepWorkingHours.vue` | Atalhos (Seg a Sex, Seg a Sáb, todos os dias), `WorkingHoursFields` compartilhado, "copiar o primeiro horário", resumo de dias e horas. Botão **Voltar aos dados da clínica**. |
| 3 Tudo pronto | `steps/StepReady.vue` | Resumo da clínica salva (foto, endereço, dias abertos) e **Escolher meu plano**. Gradiente verde leve e confete. |
| 4 Planos | `steps/StepSubscription.vue` | Cabeçalho com **Voltar aos horários**, clínica (foto, nome, CNPJ) e menu da conta (nome, e-mail, clínica, suporte, sair). Sem o card "Pagamento protegido por Stripe". Menu da conta abre alinhado à esquerda do botão (`UserDropdown` prop `align="left"`) para não sair da tela. No celular (até 760px): logo + voltar na primeira linha, botão do usuário (com nome) e card da clínica lado a lado com o mesmo raio de borda, e rodapé fixo com o **Total hoje** e o botão **Continuar** (plano selecionado) com anel de borda girando, mesma técnica do "Ver agora" da retrospectiva. O resumo de cobrança em grade fica oculto nesse tamanho. |
| 5 Retorno | `PaymentSuccess.vue` | Confirmando (etapas) e "tudo certo" com primeiros passos: **WhatsApp em destaque**, paciente, calendário e procedimentos. |

`OnboardingShell.vue` (etapas 1 a 3) tem o formulário à esquerda e, a partir de 900 px, a
prévia ao vivo da clínica sobre duas fotos que se alternam. Não há logo acima das etapas: a marca
aparece só em branco, sobre a foto. A [tela de convite](equipe.md#convite-para-quem-já-tem-conta) usa a
mesma casca sem `steps` (conteúdo no topo), com `hero` (foto com a marca no topo do celular) e o slot `aside`. `OnboardingStepper.vue` é o
indicador de etapas (o `Stepper.vue` genérico continua usado por outras telas).

## Foto da clínica

Opcional, JPG/PNG/WebP até 5 MB (validação local com a mensagem no próprio campo). O arquivo
só é enviado (`clinicStore.uploadLogo`, campo `image`) depois que a clínica existe. Se o envio
falhar, a clínica continua salva e aparecem a explicação e **Continuar sem foto**. Quando há
foto, a clínica é criada com `{ refresh: false }` e o `/me` é recarregado uma vez só, depois do
envio.

## Voltar entre etapas

- Horários -> dados: `StepCreateClinic` reabre preenchido com a clínica salva. Ao salvar, usa
  `updateClinicDetails` e só envia os campos alterados (o CNPJ não é reenviado se for o mesmo).
- Planos -> horários: `previousStep` (4 -> 2), como antes.

## Mensagens de erro (regra do AGENTS.md)

Campos: mensagem no próprio input, limpa ao editar. Falhas gerais usam `OnboardingNotice`
(`ob-notice`) com título, motivo, o que foi preservado e próximo passo, nunca texto técnico.
Todas as etapas passam pelo mesmo contrato (`describeOnboardingError`); a tabela completa de
códigos e regras está em [Onboarding: contrato de erros](onboarding-contrato.md).

| Situação | Onde | Ação oferecida |
| --- | --- | --- |
| Sem conexão | Salvar clínica/horários, checkout | Tentar novamente |
| Erro do servidor / Stripe indisponível (`CHECKOUT_UNAVAILABLE`, `CHECKOUT_FAILED`) | Idem | Tentar novamente, Falar com o suporte |
| Plano não disponível (`CHECKOUT_CONFIG_ERROR`) | Checkout | Falar com o suporte |
| 401 sessão expirada | Horários, checkout | Entrar novamente |
| 429 / `wait` | Checkout | Tentar novamente com contagem |
| 409 `TRIAL_ACTIVE` | Checkout | Ir para o painel (`dashboard`) |
| Foto inválida/grande/falha no envio | Etapa 1 | Trocar foto, Continuar sem foto |
| Horário: nenhum dia aberto / fechamento antes da abertura | Etapa 2 | Mensagem no formulário |

### Retorno do checkout e estados novos

| Situação | Como o app detecta | Tela |
| --- | --- | --- |
| Checkout cancelado | `?payment=canceled` (`cancel_url` da API), sem assinatura | Planos com aviso "Checkout cancelado... nada foi cobrado" (a query é removida para o aviso não voltar ao recarregar) |
| Pagamento não aprovado | `paymentIssue` em `/v2/auth/me` (assinatura `past_due`, `unpaid`, `incomplete`...) no retorno `?payment=success` ou `canceled` | Planos com "Pagamento não aprovado" e **Tentar com outro cartão** (abre o portal da Stripe via `createPortalSession`, sem criar segunda assinatura) |
| Falha ao carregar os planos | `sessionValidationUnavailable` sem clínica em cache depois de `fetchUser` | Painel "Não foi possível carregar os planos" com Tentar novamente e suporte |
| Pagamento confirmado | `?payment=success` com assinatura ativa/em teste e sem `paymentIssue` | `PaymentSuccess` |

`src/utils/apiError.js` (`parseApiError`) lê os dois formatos de erro da API (plano e envelope
`{ error: { code, message, details } }`) e entrega `code`, `message`, `action`, `retryable` e
`retryAfterSeconds`. Os códigos do checkout (`CHECKOUT_UNAVAILABLE`, `CHECKOUT_RATE_LIMITED`,
`CHECKOUT_IN_PROGRESS`, `CHECKOUT_CONFIG_ERROR`, `CHECKOUT_FAILED`) estão em
`api-agendadoutor/docs/ASSINATURA_E_TRIAL.md#erros-do-checkout`. `action: 'wait'` mostra o botão
com contagem regressiva; `support` esconde "Tentar novamente".

## Animações e desempenho

Estilos compartilhados em `src/assets/css/onboarding.css` (prefixo `ob-`).

- Só `transform` e `opacity` são animados; barras de progresso usam `scaleX`, o brilho do
  botão usa `translateX`, sombras de hover mudam por `opacity` de um pseudo-elemento.
- Nenhuma animação de `width`, `left`, `box-shadow` ou `filter`.
- `prefers-reduced-motion: reduce` zera animações e transições do onboarding, remove o
  confete (inclusive o `canvas-confetti`) e a troca automática de fotos.
- Loops infinitos (brilho, halo, troca de fotos) pausam quando a aba fica em segundo plano
  (`ob-paused`, ligado por `visibilitychange` no shell).
- A rotação automática de frases foi removida (era um `setInterval` que re-renderizava).
- Barra de rolagem personalizada (`ob-scroll`) no painel do formulário e na tela de planos.

## Como testar

- `npm run test:signup` (inclui `signup-step-subscription`, `signup-working-hours`,
  `signup-payment-success`).
- `npm run dev:onboarding-preview` abre `http://127.0.0.1:5190/?v=1|2|3|plans|success|pending`
  com stores simulados; `&fail=500|401|429|409|offline` simula falhas do checkout/horários; `&rs=canceled|declined` mostra os retornos do checkout.
  `?v=invite` abre a tela de convite (parâmetros em [Equipe](equipe.md#convite-para-quem-já-tem-conta)).

## Riscos do fluxo

Problemas que podiam deixar a pessoa presa ou cobrada duas vezes, e o que o app faz.
Testes: `tests/signup-onboarding-risks.spec.js` e `tests/signup-onboarding-risks-ui.spec.js`
(`npm run test:signup`). A parte da API está em `api-agendadoutor/docs/ASSINATURA_E_TRIAL.md#riscos-do-onboarding`.

| Risco | O que acontece agora |
| --- | --- |
| Recarregar a página na etapa de horários pulava direto para os planos e a clínica ficava sem expediente | `resumeStep` (`src/utils/onboardingResume.js`): clínica sem `workingHours` volta para os horários |
| Digitar um CEP e trocar rápido: a resposta do CEP antigo chegava depois e sobrescrevia o endereço | `createLatestGuard`: só a última consulta preenche; busca cancelada ao sair da etapa |
| Voltar dos horários refazia a busca do CEP salvo e apagava ajustes no endereço | CEP igual ao da clínica salva não é consultado |
| A resposta da criação se perdia (rede móvel) com a clínica já salva; o reenvio dava "já possui clínica" e a pessoa não saía da etapa | `mayHaveCreatedClinic` + `recoverCreatedClinic`: confere a conta, segue com a clínica e grava só o que mudou |
| Quem já pagou voltava aos planos (botão voltar, outra aba) e podia assinar de novo | API recusa com `ALREADY_SUBSCRIBED` (aviso "Sua assinatura já está ativa" → painel) |
| Quem está em atraso voltava ao onboarding e abria um checkout novo | API recusa com `SUBSCRIPTION_PAST_DUE` (aviso com "Atualizar cartão", que abre o portal) |
