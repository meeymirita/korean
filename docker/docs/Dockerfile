# Документация проекта (VitePress, docs/docs-site.md): сборка статического сайта и раздача Caddy.
# Контекст сборки: корень репозитория (нужны README.md, CLAUDE.md, docs/ и docs-site/); лишнее отсекает Dockerfile.dockerignore рядом.
ARG CADDY_IMAGE=caddy:2.11.9-alpine

FROM node:26-bookworm-slim AS build
WORKDIR /app/docs-site
COPY docs-site/package*.json ./
RUN npm ci
COPY docs-site ./
COPY README.md CLAUDE.md /app/
COPY docs /app/docs
RUN npm run build

FROM ${CADDY_IMAGE}
COPY docker/docs/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/docs-site/.vitepress/dist /srv
EXPOSE 80
