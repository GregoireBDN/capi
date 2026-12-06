# The production database image (#754, ADR 0011): the official Postgres 17
# Alpine image plus the pgaudit extension, so that a direct session as the
# superuser leaves a line per table it reads or writes, never the statement or
# its values (settings in docker-compose.prod.yml and
# apps/api/src/database/audit.ts).
#
# Stays on Alpine (musl): a glibc base sorts text differently, and the
# production volume would need a REINDEX. Majors (Postgres 18) are chosen by
# hand, with pgaudit's matching major.

# pgaudit 17.x is the line for Postgres 17; the tag's commit is checked, so a
# moved tag fails the build.
ARG PGAUDIT_VERSION=17.2
ARG PGAUDIT_COMMIT=0ba8e31123ee511850c78ab678de7f7706ba79dd

FROM postgres:17-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73 AS build
ARG PGAUDIT_VERSION
ARG PGAUDIT_COMMIT
# The base image drops its build dependencies; the server headers include
# OpenSSL's and Kerberos' (libpq-be.h).
RUN apk add --no-cache build-base git openssl-dev krb5-dev
RUN git clone --quiet --depth 1 --branch "$PGAUDIT_VERSION" https://github.com/pgaudit/pgaudit.git /src \
  && test "$(git -C /src rev-parse HEAD)" = "$PGAUDIT_COMMIT"
WORKDIR /src
# with_llvm=no: no JIT bitcode (it needs clang and LLVM, and pgaudit has no
# use for JIT). Installed into /out, copied alone into the final image.
RUN make USE_PGXS=1 with_llvm=no \
  && make USE_PGXS=1 with_llvm=no install DESTDIR=/out

FROM postgres:17-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73
# Alpine fixes published after the base image's digest are taken at build
# time instead of waiting for a new digest (#687). The entrypoint drops from
# root to `postgres` with gosu, a Go binary whose standard library the Trivy
# scan keeps flagging: Alpine's su-exec (C, same arguments) takes its place.
# Removed, then linked under /usr/bin (later in PATH): a file overwritten in
# place stays in the base layer, where Trivy still finds it.
RUN apk upgrade --no-cache \
  && apk add --no-cache su-exec \
  && rm /usr/local/bin/gosu \
  && ln -s "$(command -v su-exec)" /usr/bin/gosu \
  && gosu postgres true
COPY --from=build /out/ /
