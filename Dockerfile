# Imagem do CRM (SPA Vite) para a VPS (docs/deploy-vps.md).
# Build no Coolify (build pack "dockerfile"). Variaveis VITE_* entram no bundle na hora do build
# e sao PUBLICAS: nunca coloque segredo nelas.

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

ARG VITE_API_BASE_URL
ARG VITE_API_URL
ARG VITE_LANDING_URL
ARG VITE_SENTRY_DSN
ARG VITE_CLARITY_PROJECT_ID
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_FIREBASE_MEASUREMENT_ID
ARG VITE_FIREBASE_VAPID_KEY
# Sessao em cookie HttpOnly (docs/autenticacao.md). A API precisa listar a origem deste app.
ARG VITE_AUTH_COOKIES=true
# BUILD_MODE=dev desliga Sentry e Clarity (so o modo de producao os liga).
ARG BUILD_MODE=production
RUN npx vue-tsc --noEmit && npx vite build --mode "$BUILD_MODE"

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/health || exit 1
