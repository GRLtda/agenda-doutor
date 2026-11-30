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
| 4 Planos | `steps/StepSubscription.vue` | Cabeçalho com **Voltar aos horários**, clínica (foto, nome, CNPJ) e menu da conta (nome, e-mail, clínica, suporte, sair). Sem o card "Pagamento protegido por Stripe". |
| 5 Retorno | `PaymentSuccess.vue` | Confirmando (etapas) e "tudo certo" com primeiros passos: **WhatsApp em destaque**, paciente, calendário e procedimentos. |

`OnboardingShell.vue` (etapas 1 a 3) tem o formulário à esquerda e, a partir de 900 px, a
prévia ao vivo da clínica sobre duas fotos que se alternam. `OnboardingStepper.vue` é o
indicador de etapas (o `Stepper.vue` genérico continua usado por outras telas).

## Foto da clínica

Opcional, JPG/PNG/WebP até 5 MB (validação local com a mensagem no próprio campo). O arquivo
só é enviado (`clinicStore.uploadLogo`, campo `image`) depois que a clínica existe. Se o envio
falhar, a clínica continua salva e aparecem a explicação e **Continuar sem foto**.

## Voltar entre etapas

- Horários -> dados: `StepCreateClinic` reabre preenchido com a clínica salva. Ao salvar, usa
  `updateClinicDetails` e só envia os campos alterados (o CNPJ não é reenviado se for o mesmo).
- Planos -> horários: `previousStep` (4 -> 2), como antes.

## Mensagens de erro (regra do AGENTS.md)

Campos: mensagem no próprio input, limpa ao editar. Falhas gerais usam aviso (`ob-notice`)
com título, motivo e próximo passo, nunca texto técnico:

| Situação | Onde | Ação oferecida |
| --- | --- | --- |
| Sem conexão | Salvar clínica/horários, checkout | Tentar novamente |
| Erro do servidor (5xx) | Idem | Tentar novamente, Falar com o suporte |
| 401 sessão expirada | Horários, checkout | Entrar novamente |
| 429 muitas tentativas | Checkout | Tentar novamente |
| 409 `TRIAL_ACTIVE` | Checkout | Ir para o painel (`dashboard`) |
| Foto inválida/grande/falha no envio | Etapa 1 | Trocar foto, Continuar sem foto |
| Horário: nenhum dia aberto / fechamento antes da abertura | Etapa 2 | Mensagem no formulário |

Não implementados (não existem no contrato atual): variantes de pagamento recusado e
checkout cancelado (a Stripe devolve ao app sem sinal próprio) e "falha ao carregar planos"
(os planos são fixos no front).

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
  com stores simulados; `&fail=500|401|429|409|offline` simula falhas do checkout/horários.
