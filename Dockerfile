# BOhub-front — Vite SPA → nginx static (Dokploy)
# Build-time Vite env (baked into JS). Pass as Docker build args / Dokploy env.

FROM node:22-bookworm-slim AS build

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.17.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# Vite only embeds VITE_* at build time
ARG VITE_ENV=Production
ARG VITE_API_URL_PROD=https://api.hub.bocode.es
ARG VITE_API_URL_DEV=http://localhost:8000
ARG VITE_JIRA_BASE_URL=https://bocode.atlassian.net

ENV VITE_ENV=$VITE_ENV \
    VITE_API_URL_PROD=$VITE_API_URL_PROD \
    VITE_API_URL_DEV=$VITE_API_URL_DEV \
    VITE_JIRA_BASE_URL=$VITE_JIRA_BASE_URL

RUN pnpm run build

FROM nginx:1.27-alpine AS production

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
