# Deploy do CRM na VPS (Coolify)

O CRM é um SPA do Vite servido por nginx (imagem `nginxinc/nginx-unprivileged`, porta 8080), construído
pelo Coolify com o `Dockerfile` da raiz. O que antes era do `vercel.json` (fallback do SPA, `/health` e
cache) está em `nginx.conf`. As proteções do navegador (CSP e afins) ficam em `security-headers.conf`, incluído em cada
`location`, e têm espelho no `vercel.json`: mude os dois juntos.

## Ambientes

| Ambiente | URL | API |
| --- | --- | --- |
| DEV | `https://app-dev.agendadoutor.com` | `https://api-dev.agendadoutor.com` |

## Variáveis (`VITE_*`)

São lidas **na hora do build** e ficam no JavaScript entregue ao navegador: são públicas, nunca coloque
segredo nelas. No Coolify devem estar marcadas como *Build Variable* (e as `ARG` correspondentes estão
declaradas no `Dockerfile`).

`VITE_API_BASE_URL`, `VITE_API_URL`, `VITE_LANDING_URL`, `VITE_FIREBASE_*` (chaves públicas do Firebase),
`VITE_SENTRY_DSN` e `VITE_CLARITY_PROJECT_ID`.

`BUILD_MODE` (padrão `production`): no DEV use `dev`, que mantém o build otimizado mas **desliga Sentry e
Clarity** (`src/main.ts` e `src/services/clarity.js` só os ligam fora dos modos `dev`, `development` e
`test`). Assim erros e sessões de teste não poluem a telemetria de produção.

## Cache

`/assets/*` (arquivos com hash): `immutable`, 1 ano. `index.html`, `sw.js`, `firebase-messaging-sw.js` e as
rotas do SPA: `no-store`, para que um deploy novo apareça sem limpar o cache. `/health` devolve
`health.json`.

Arquivo inexistente em `/assets/` **não pode ficar em cache**. Durante uma publicação, alguém pode pedir um arquivo que ainda não
chegou; guardado por 1 ano, o "não encontrado" quebra a tela para todos, mesmo depois de o arquivo existir.

- **nginx:** o cache longo vale só para arquivo existente (sem `always`); o 404 responde `no-store`.
- **Vercel:** o cabeçalho vale para o caminho, exista ou não o arquivo. Por isso `Cloudflare-CDN-Cache-Control: no-store` impede o
  Cloudflare de guardar `/assets/*`. A Vercel e o navegador continuam com o cache longo.

Se uma tela ficar quebrada após publicar, limpe o cache do Cloudflare (Purge Cache) em vez de renomear o arquivo.

## Testar localmente

```powershell
docker build --build-arg BUILD_MODE=dev --build-arg VITE_API_BASE_URL=https://api-dev.agendadoutor.com -t crm-dev .
docker run --rm -p 8080:8080 crm-dev
```

Abra `http://localhost:8080` e `http://localhost:8080/health`.

## Limitações

- Mudar uma `VITE_*` exige novo build (não é variável de execução).
- A API libera qualquer origem (`cors()`); não há lista de origens a atualizar ao criar um domínio novo.
- Links de e-mail e OAuth usam `FRONTEND_URL` e `OAUTH_REDIRECT_BASE_URL` da API: no DEV devem apontar
  para `https://app-dev.agendadoutor.com`.
