FROM node:22-alpine AS base
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@12.21.0 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml turbo.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY apps/api/package.json ./apps/api/

RUN pnpm install --frozen-lockfile --config.strict-dep-builds=false

COPY packages/shared ./packages/shared
COPY packages/db ./packages/db
COPY apps/api ./apps/api
RUN chmod +x apps/api/entrypoint.sh

RUN pnpm --filter @maktab/shared build \
 && pnpm --filter @maktab/db build \
 && pnpm --filter @maktab/api build

EXPOSE 4000
ENV NODE_ENV=production
CMD ["./apps/api/entrypoint.sh"]
