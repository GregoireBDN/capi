FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS builder
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
# The typed API client (apps/web/src/api) is generated and git-ignored: build
# it from the API's OpenAPI spec before bundling the web app.
RUN pnpm generate
RUN pnpm --filter @capi/web build

FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS runner
# The runtime only runs `node`: drop the package managers bundled with the base
# image (npm, npx, corepack, yarn), whose own dependencies show up in the
# Trivy scan (#101) and are never used here.
# Alpine fixes published after the base image's digest (busybox, openssl…)
# are taken at build time instead of waiting for a new digest (#687).
# The build cache keeps the upgraded layer as long as this line is unchanged,
# so a fix published since (busybox CVE-2026-38754) is only taken when
# ALPINE_FIXES changes: set it to the day of a Trivy refusal (#1165).
ARG ALPINE_FIXES=2026-12-17
RUN echo "Alpine fixes of $ALPINE_FIXES" && apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/apps/web/.output .
# The admin site (#1682): a second server in the same image, started by the
# `admin` service of docker-compose.prod.yml instead of the one below.
COPY --from=builder /app/apps/web/.output-admin ./admin
EXPOSE 3000
# Unprivileged user of the base image; the app files stay owned by root (read-only for it).
USER node
CMD ["node", "server/index.mjs"]
