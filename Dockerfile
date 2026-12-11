# ---- BASE ----
FROM node:26.15.0-alpine3.24@sha256:5ad993aa6dbdfde1ee44f2e9d3cfba127e9985815965d4269b7ade77b54a8392 AS base
RUN npm install -g pnpm

# ---- BUILDER ----
FROM base AS builder
WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/common/package.json ./packages/common/
COPY packages/web/package.json ./packages/web/
COPY packages/socket/package.json ./packages/socket/
COPY packages/e2e/package.json ./packages/e2e/

RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

COPY . .

RUN pnpm build

# ---- RUNNER ----
FROM cgr.dev/chainguard/wolfi-base@sha256:b703df354bf5476e0acc2480d13de2fd91515d2fb817820ccadc7bc5585917d0 AS runner

RUN sed -i "s/=.*//" /etc/apk/world \
    && apk upgrade --no-cache && apk add --no-cache nginx-mainline nodejs-26 s6 su-exec \
    && mkdir -p /run/nginx /var/lib/nginx/tmp /var/log/nginx

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --chmod=755 docker/s6 /etc/s6

COPY --from=builder /app/packages/web/dist /app/web
COPY --from=builder /app/packages/socket/dist/index.cjs /app/socket/index.cjs

EXPOSE 3000

CMD ["s6-svscan", "/etc/s6"]
