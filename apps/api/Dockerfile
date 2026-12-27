FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS builder
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @capi/api build
# Copies the package's `files` (dist/ and the drizzle/ migrations, read by
# `node dist/database/migrate.js` as /app/drizzle) plus production
# dependencies. `--legacy`: pnpm 10 otherwise only deploys injected workspace
# packages (ERR_PNPM_DEPLOY_NONINJECTED_WORKSPACE). The API requires
# `@capi/shared/modules` and `/year-ahead` at runtime: the compiled `dist/`, built by
# the package's `prepare` during the install above and copied with it.
RUN pnpm --filter @capi/api deploy --prod --legacy /prod/api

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
# Listen on every interface of the container (Fastify defaults to localhost),
# so `web` reaches it as api:4000. Never publish this port (see compose file).
ENV HOST=0.0.0.0
COPY --from=builder /prod/api .
EXPOSE 4000
# The document vault (#789): encrypted files only, on the `documents` volume
# of the compose file; a new volume takes this directory's owner.
RUN mkdir -p /data/documents && chown node:node /data/documents
ENV DOCUMENTS_DIR=/data/documents
# Unprivileged user of the base image; the app files stay owned by root (read-only for it).
USER node
# Probe the real Terminus health endpoint (checks the DB, and SMTP when it is
# configured). A 5xx makes `fetch` resolve with `ok: false`, so the container
# is reported unhealthy.
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]
