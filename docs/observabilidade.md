# Sentry e Microsoft Clarity

O Sentry em src/main.ts e o Clarity em src/services/clarity.js ficam desativados quando import.meta.env.DEV e verdadeiro ou MODE e dev, development ou test. Isso inclui o servidor Vite de desenvolvimento mesmo com um modo personalizado. Nenhum cliente Sentry, tracing, replay, script ou fila Clarity e inicializado. Eventos Clarity tambem sao ignorados nesses ambientes, inclusive se window.clarity ja existir.

Nos demais ambientes, Sentry usa VITE_SENTRY_DSN e MODE; Clarity usa VITE_CLARITY_PROJECT_ID com o ID padrao existente.

## Painel do Sentry

Organização "Agenda Doutor" (endereço `clinic-6a`), projetos "Agenda Doutor - CRM" (`agenda-frontend`) e
"Agenda Doutor - API" (`node`). Os endereços não mudaram, para não quebrar links nem o DSN. Em Security & Privacy:
limpeza de dados obrigatória, filtros padrão, IP não guardado, compartilhamento público desligado e lista de campos
escondidos (CPF, telefone, e-mail, prontuário, `propsData`, `modelValue` etc.). Dado pessoal novo em erro entra nessa lista.

O monitor "Agenda Doutor - API no ar" consulta `https://api.agendadoutor.com/health` a cada minuto e abre um aviso após
3 falhas seguidas. Se o endereço da API mudar, atualize o monitor.

## O que não vai para o Sentry

As regras ficam em `src/services/sentryPolicy.js`. Só sai da lista o que não tem correção no código:

- **Prévias da Vercel** (`*.vercel.app`): o Sentry nem inicia. Só o robô de captura de tela as abre, e a API recusa esse endereço.
- **HTTP 409:** resposta prevista, com aviso na própria tela (termo já assinado, arquivo do chat ainda a caminho).
- **Aparelho sem internet** (`navigator.onLine` falso).
- **Arquivo do app que não baixou, quando a página recarrega sozinha.** Se falhar de novo, a pessoa vê o aviso e o erro é enviado.

"Login mestre usado" (`security: master-login`, projeto da API) **não é defeito**: é o alerta de segurança de cada uso do login
mestre. Confirme quem entrou antes de resolver.

## Gravação de tela do Sentry (dado de saúde)

O replay grava **só quando há erro** (`replaysSessionSampleRate: 0`, `replaysOnErrorSampleRate: 1`), com textos, campos e imagens
escondidos (`maskAllText`, `maskAllInputs`, `blockAllMedia`). Não ative `networkDetailAllowUrls`: ele envia o corpo das requisições,
que traz nome, CPF e prontuário. O teste `auth-resilience-lazy-loading.spec.js` (`npm run test:auth`) falha se isso mudar.
`attachProps: false` impede que um erro num campo envie o valor digitado nele. Não remova.

O mascaramento do Clarity é definido no painel do Clarity, não no código.

Validacao: iniciar npm run dev e conferir ausencia de requisicoes para Sentry e clarity.ms, inclusive ao provocar erro ou clicar em acoes rastreadas. Em build de producao, as integracoes ficam ativas.

O `RangeError: Invalid time value` no clique do cabeçalho do Calendário (16/10/2026) vinha do VueCal, que não é mais usado:
[Calendário](calendario.md).

Falhas de rede/timeout e HTTP 408/429/5xx ativam o aviso global sem apagar a
sessão. O interceptor encaminha essas falhas ao Sentry, exceto as da lista acima;
cancelamentos intencionais não geram esse aviso nem captura nesse interceptor. Contrato,
limitações e testes: [Autenticação e indisponibilidade](autenticacao.md).
