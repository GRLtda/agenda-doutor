# Carregamento das telas sob demanda

Cada tela baixa só quando é aberta. O arquivo de entrada tem apenas o necessário para iniciar o app.

## Regras

- **Rotas:** em `src/router/index.js` e `src/router/dashboard.js`, toda tela usa `() => import(...)`. Nunca `import X from '...vue'`.
- **Partes pesadas dentro de uma tela** (editor de texto, diagrama de workflows, Configurações, Perfil): use
  [`lazyComponent`](../src/utils/lazyComponent.js). Ele mostra esqueleto, tenta mais duas vezes e, se a conexão falhar, exibe
  [`LazyLoadError`](../src/components/global/LazyLoadError.vue). Em modais e gavetas, passe `{ overlay: true }`.
- **Animação decorativa** (`LottieAnimation`): `defineAsyncComponent` simples; se não baixar, a mensagem de sucesso aparece sem ela.
- **Convite da Retrospectiva** (`Banner` do design do ano): opcional; se não baixar, o painel segue sem ele e sem erro.
- **CSS de biblioteca** (`vue-datepicker`, `vue-cal`, `vue-flow`): importe no próprio componente que usa. Outra tela não o carrega mais.

- **Bandeiras dos países:** ficam em arquivos próprios (`assetsInlineLimit` em `vite.config.ts`) e só baixam as que aparecem.
- **Formatadores** (`Intl.NumberFormat`, `Intl.DateTimeFormat`): crie uma vez, fora da função. Criar um a cada chamada travava o Financeiro e o Calendário.
- **Gráficos:** monte depois da primeira pintura, com altura reservada (`chartsReady` em `FinanceiroResumoView.vue`).
- **Consultas ao abrir:** cada dado é pedido uma vez. `getSubscriptionStatus` divide a consulta em andamento entre quem pedir junto.

## Como o roteador trabalha

1. Ao navegar, a guarda começa a baixar a tela enquanto confere a conta (`preloadRouteViews`).
2. Quatro segundos depois da primeira tela logada, Resumo, Calendário, Pacientes e Atendimentos baixam em segundo plano, um por vez
   (`preloadMainViews`). Não acontece com economia de dados ligada nem em conexão classificada pelo navegador como 3G ou pior.
3. Se uma tela não baixar (queda de conexão ou versão nova publicada), a página recarrega uma vez no endereço pedido. Se falhar de
   novo em menos de 10 segundos, o `App.vue` mostra o `LazyLoadError` (`src/services/routeLoadFailure.js`), nunca tela em branco.
   Antes de recarregar, `src/services/assetRecovery.js` busca de novo, sem cache, os arquivos que falharam (espera no máximo
   3 segundos): um "não encontrado" guardado pelo navegador faria a tela falhar outra vez.

## Service worker

`src/services/serviceWorker.js` registra o `/sw.js` depois do carregamento, só na versão publicada. A falha é tratada e não
afeta o uso. Não volte `injectRegister` para `'auto'` no `vite.config.ts`: o registro gerado não trata a falha.

## Chamadas repetidas

- `src/utils/sharedRequest.js`: pedidos iguais ao mesmo tempo viram um só. Os stores usam nas listas.
- `/v2/auth/me` não roda a cada troca de tela: a conta vale por 3 minutos. Mudança de permissão, assinatura exigida ou
  acesso negado invalidam na hora (`markUserStale`).
- As telas de entrada ficam em `/acesso`, com caminhos próprios (`/login`, `/register`), para não disputar o endereço `/`.
  Por isso `/?settings=1&tab=cargos` e `/?profile=1` sobrevivem ao F5. Depois do login, a pessoa volta ao endereço
  pedido, só se for interno (`src/utils/internalPath.js`).
- `/componentes` só existe em desenvolvimento, e `proposta-comercial.html` não entra no build.
- Tela muito grande guarda os estilos em arquivo próprio ao lado (`<style scoped src="./Tela.css">`) e as regras que
  não dependem da tela num `.js` testado (ex.: `facialPlanning.js`).

## Testes

`npm run test:auth` inclui `auth-resilience-lazy-loading.spec.js`: nova tentativa, aviso de falha e proibição de tela importada de forma fixa. `auth-resilience-subscription-status.spec.js` cobre a consulta dividida.
`auth-resilience-sentry.spec.js` cobre a recuperação de arquivos, a repetição de consulta e o que vai ao Sentry.
Medições em [Celular e desempenho](testes/celular-e-desempenho.md).
