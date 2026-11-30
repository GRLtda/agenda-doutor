# Onboarding: contrato de erros entre app e API

Toda falha do onboarding vira um aviso que diz **o que aconteceu**, **o que foi preservado** e **o que fazer agora**. A pessoa nunca fica sem uma ação.

- Códigos e respostas da API: `api-agendadoutor/docs/ONBOARDING_CONTRATO.md`
- Tradução no app: `src/utils/onboardingErrors.js` (`describeOnboardingError(step, error)`)
- Componente: `src/components/pages/onboarding/OnboardingNotice.vue`
- Contagem regressiva para `wait`/429: `src/composables/useRetryCountdown.js`
- Testes: `tests/signup-onboarding-contract.spec.js`, `tests/signup-create-clinic.spec.js`, `tests/signup-step-subscription.spec.js`

## Formato aceito

`parseApiError` (`src/utils/apiError.js`) lê os dois formatos que a API devolve:

- Plano: `{ code, message, action, fields }` (clínica, horários, foto, uso)
- Envelope: `{ success: false, error: { code, message, details: { action, retryable, retryAfterSeconds } } }` (checkout)

## Etapas

| Etapa (`step`) | Chamada | O que fica preservado |
| --- | --- | --- |
| `clinic` | `POST/PUT /v1/clinics` | Dados no formulário |
| `hours` | `PUT /v1/clinics` (workingHours) | Horários na tela |
| `logo` | `POST /v1/clinics/logo` | Clínica salva; sempre oferece "Continuar sem foto" |
| `checkout` | `POST /v1/subscriptions/checkout` | Nada cobrado; clínica salva |
| `portal` | `POST /v1/subscriptions/portal` | Nada cobrado |

## Regras de decisão (em ordem)

1. Sem conexão → aviso amarelo, ação `retry`.
2. `401` → sessão terminou, ação `login`.
3. `TRIAL_ACTIVE` → info, ação `panel`.
4. `CLINIC_ALREADY_EXISTS` → info, o fluxo segue para os horários.
5. `STORAGE_QUOTA_EXCEEDED` → `skip_photo` e `support`.
6. `fields` presente → a mensagem vai no próprio campo (regra do AGENTS.md); `fields.workingHours` aparece no bloco de horários.
7. `action: fix_fields` → pede ajuste; na foto, oferece `skip_photo`.
8. `429` ou `action: wait` → botão "Tentar novamente em Ns" com `retryAfterSeconds` (60 s por padrão no 429).
9. `action: support` ou `retryable: false` → ação `support` (WhatsApp).
10. `5xx` ou `action: retry` → `retry` e `support`.
11. Qualquer outro caso → `retry` e `support`.

Ações conhecidas pelas telas: `retry`, `support`, `login`, `panel`, `skip_photo`, `update_card`. O teste "nunca deixa o usuário sem saída" garante que todo código da API gera pelo menos uma ação ou uma mensagem de campo.

## Desempenho

- Ao criar a clínica com foto, o app chama `createClinic(data, { refresh: false })` e só faz um `/me` depois do envio da foto (antes eram dois).
- Se a foto falha, o app atualiza o usuário uma vez e mostra o motivo sem perder a clínica.
- Ao concluir os horários, o wizard não espera mais 2 s nem recarrega o `/me`: decide pelo status da assinatura já carregado.
