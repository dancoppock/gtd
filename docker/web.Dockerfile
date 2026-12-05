FROM node:26.14.0-bookworm-slim AS build

RUN npm install --global corepack@0.36.0 && corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json

RUN pnpm install --frozen-lockfile

COPY packages/contracts packages/contracts
COPY apps/web apps/web

RUN pnpm --filter @gtd/web build

FROM nginx:1.30.8-trixie

RUN apt-get update \
  && apt-get install -y --no-install-recommends apache2-utils \
  && rm -rf /var/lib/apt/lists/*

COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/web/10-basic-auth.sh /docker-entrypoint.d/10-basic-auth.sh
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

RUN chmod +x /docker-entrypoint.d/10-basic-auth.sh

EXPOSE 80
