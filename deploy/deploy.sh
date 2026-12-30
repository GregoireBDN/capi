#!/usr/bin/env bash
# Deploy a Capi release on the server (see docs/runbooks/deploy.md).
#
#   deploy.sh vX.Y.Z [compose-file]
#   deploy.sh --staging [--reset-demo] sha-<commit> [compose-file]
#
# Runs as the `deploy` user in CAPI_DIR (FINANCES_DIR before #464; default
# /srv/capi), next to docker-compose.prod.yml and .env. Steps: install the
# release's compose file (when given), set CAPI_VERSION in .env, pull the images, run the
# migrations then the seed from the new API image, `up -d`, and poll the health
# endpoint through `web`. If any step fails after .env was changed, the previous
# version (and compose file) is restored and brought back up, and the script
# exits non-zero. Concurrent runs are refused (flock).
#
# The app was named « Finances » until #464 (docs/runbooks/rename.md): a
# release before it names the version FINANCES_VERSION and the adapter's
# service `finances-mcp`. So that a rollback to one of them works, .env gets
# both CAPI_VERSION and FINANCES_VERSION, with the same value, and the adapter
# is found under either name.
#
# The compose project is the one the compose files name (`name:`, the
# staging override's for staging), passed with `-p`. When a release changes it
# (#464's step B: `finances` → `capi`, `finances-staging` → `capi-staging`, or
# back on a rollback), the database volume keeps its name (DB_VOLUME in .env)
# and two Postgres must never run on it: the script checks that the volume
# exists, stops the project it replaces (`down`, never `-v`) just before the
# migrations, and on a failure stops the new project before starting the
# previous one again.
#
# The remote MCP adapter (`capi-mcp`, #328) is part of the release only
# when the compose file has it and its profile is on (COMPOSE_PROFILES in
# .env): it is then pulled and health-checked too, and a rollback to a version
# without it removes its container (`--remove-orphans`).
#
# The admin site (`admin`, #1682) likewise: `web`'s image started a second
# time when the `admin` profile is on, health-checked with it.
#
# --staging (#421, docs/runbooks/staging.md) deploys a commit of main to the
# staging project instead: the directory defaults to /srv/capi-staging, the
# version is an image tag sha-<commit>, the compose project must end in
# `-staging` (and must not in production), and it runs docker-compose.prod.yml with the
# docker-compose.staging.yml override (installed from the compose file's
# directory along with it). After the seed it fills an empty database with the
# demo data (seed-demo.js --if-empty) and keeps one that has data, so staging's
# data survives a deploy (#494); --reset-demo wipes it and seeds the demo data
# again (seed-demo.js --reset). It refuses to run the MCP adapter, and refuses a configuration that
# would answer on one of `web`'s production aliases on the `proxy` network.
#
# Before anything is pulled or started, the configuration goes through the
# compose policy (#918, check-compose-policy.sh): no privileged container, host
# namespace, added capability (but the database's), bind mount or Docker
# socket. The server's root-owned copy (COMPOSE_POLICY_SYSTEM) is used when it
# is installed, else the one shipped next to this script; with neither, a
# warning (the workflows ship it once their patch is applied).
#
# Images run by digest (#921), not by tag: a GHCR tag can be overwritten, a
# digest cannot. The workflow ships `images.env` next to the compose file, with
# the digests of what it built (and the database image's, read at release
# time); they go into .env, which the compose file reads. Once a version is
# healthy its digests are kept in digests/<version>: a redeploy or a rollback
# runs exactly those, and in production a build of the same tag with other
# digests is refused (delete the record to accept it). A version with no record and no images.env (released before #921)
# is pulled by tag, with a warning.
#
# The output is also appended to deploy.log in that directory, and SIGHUP is ignored,
# so a dropped SSH connection (cancelled CI job) doesn't stop a deploy halfway.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# Installed by root from the infra repo, never by a deploy (#918).
COMPOSE_POLICY_SYSTEM=/usr/local/lib/capi/check-compose-policy.sh

mode=production
reset_demo=false
if [[ ${1:-} == --staging ]]; then
  mode=staging
  shift
  if [[ ${1:-} == --reset-demo ]]; then
    reset_demo=true
    shift
  fi
fi

if [[ $mode == staging ]]; then
  DEPLOY_DIR=${CAPI_DIR:-${FINANCES_DIR:-/srv/capi-staging}}
  VERSION_PATTERN='^sha-[0-9a-f]{7,40}$'
  COMPOSE_FILES=(docker-compose.prod.yml docker-compose.staging.yml)
else
  DEPLOY_DIR=${CAPI_DIR:-${FINANCES_DIR:-/srv/capi}}
  VERSION_PATTERN='^v[0-9]+\.[0-9]+\.[0-9]+$'
  COMPOSE_FILES=(docker-compose.prod.yml)
fi
HEALTH_RETRIES=${HEALTH_RETRIES:-36}
HEALTH_INTERVAL=${HEALTH_INTERVAL:-5}
HEALTH_URL=http://localhost:3000/api/health
# The adapter's service: capi-mcp, or finances-mcp in a compose file before
# #464. Set by mcp_enabled from the compose file in place.
MCP_SERVICE=capi-mcp
MCP_SERVICES=(capi-mcp finances-mcp)
# Served by the adapter from its configuration: no API call, one log line.
MCP_HEALTH_URL=http://localhost:4100/.well-known/oauth-protected-resource

# web's and the admin site's aliases on the shared `proxy` network, Caddy's
# production upstreams (finances-web before #464).
PRODUCTION_WEB_ALIASES=(capi-web finances-web capi-admin)
ENV_FILE=.env
# One file per version that was deployed healthy: its images by digest (#921).
DIGESTS_DIR=digests
# The .env lines that pin the images. CAPI_DB_IMAGE stays the operator's own
# pin, which wins over the release's.
IMAGE_LINES='^(CAPI_IMAGE_API|CAPI_IMAGE_WEB|CAPI_IMAGE_MCP|CAPI_DB_IMAGE_RELEASE)='
# Records kept on staging, which deploys every commit of main.
STAGING_RECORDS=20
LOCK_FILE=.deploy.lock
LOG_FILE=deploy.log

log() { printf '[deploy %s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

usage() {
  echo "usage: $0 vX.Y.Z [compose-file]" >&2
  echo "       $0 --staging [--reset-demo] sha-<commit> [compose-file]" >&2
  exit 2
}

version=${1:-}
new_compose=${2:-}
[[ $version =~ $VERSION_PATTERN ]] || usage
# Sources of the compose files to install, in the order of COMPOSE_FILES: the
# given file, then (staging) the override next to it.
sources=()
if [[ -n $new_compose ]]; then
  [[ -f $new_compose ]] || { echo "compose file not found: $new_compose" >&2; exit 2; }
  new_compose=$(realpath "$new_compose")
  sources=("$new_compose")
  if [[ $mode == staging ]]; then
    override=$(dirname "$new_compose")/${COMPOSE_FILES[1]}
    [[ -f $override ]] || { echo "compose file not found: $override" >&2; exit 2; }
    sources+=("$override")
  fi
fi

# The digests shipped with the release, checked line by line: only Capi's own
# images, each app image at this very version.
given_images=
if [[ -n $new_compose && -f $(dirname "$new_compose")/images.env ]]; then
  given_images=$(<"$(dirname "$new_compose")/images.env")
  registry='ghcr\.io/gregoirebdn/capi'
  digest='@sha256:[0-9a-f]{64}'
  for app in api web mcp; do
    grep -Eqx "CAPI_IMAGE_${app^^}=$registry-$app:${version//./\\.}$digest" <<<"$given_images" ||
      { echo "images.env: no digest of capi-$app:$version" >&2; exit 1; }
  done
  if grep -Evx -e "CAPI_IMAGE_(API|WEB|MCP)=$registry-(api|web|mcp):${version//./\\.}$digest" \
    -e "CAPI_DB_IMAGE_RELEASE=$registry-db:[A-Za-z0-9._-]+$digest" <<<"$given_images"; then
    echo "images.env: unexpected line (above)" >&2
    exit 1
  fi
fi

cd "$DEPLOY_DIR"
[[ -f $ENV_FILE ]] || { echo "$DEPLOY_DIR/$ENV_FILE is missing" >&2; exit 1; }

exec 9>"$LOCK_FILE"
flock -n 9 || { echo "another deploy is already running" >&2; exit 1; }

trap '' HUP
# -p: keep writing to the log file if the SSH side of the pipe goes away.
exec > >(tee -p -a "$LOG_FILE") 2>&1
tee_pid=$!
trap 'exec >&- 2>&-; wait "$tee_pid" 2>/dev/null || true' EXIT

file_args=()
for file in "${COMPOSE_FILES[@]}"; do file_args+=(-f "$file"); done
compose_args=("${file_args[@]}")
compose() { docker compose "${compose_args[@]}" "$@"; }

# The project the installed compose files name (`name:`), empty when they are
# missing or invalid.
compose_project() {
  local name
  name=$(docker compose "${file_args[@]}" config 2>/dev/null | sed -n 's/^name: *//p' | head -n 1) || true
  printf '%s\n' "${name//[\"\']/}"
}

# use_project NAME — run every later compose command in that project.
use_project() {
  PROJECT=$1
  compose_args=()
  if [[ -n $PROJECT ]]; then compose_args+=(-p "$PROJECT"); fi
  compose_args+=("${file_args[@]}")
}

# read_env NAME — the last NAME= line of .env, unquoted.
read_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d "\"' \r"
}

# The running version. FINANCES_VERSION first: this script writes both names
# with the same value, and a deploy.sh from before #464 (a rollback by tag)
# only rewrites FINANCES_VERSION, leaving CAPI_VERSION behind.
read_version() {
  local version
  version=$(read_env FINANCES_VERSION)
  [[ -n $version ]] || version=$(read_env CAPI_VERSION)
  printf '%s\n' "$version"
}

# Whether the current compose file and .env run the MCP adapter; sets
# MCP_SERVICE to its name in that compose file.
mcp_enabled() {
  local services name
  services=$(compose config --services) || return 1
  for name in "${MCP_SERVICES[@]}"; do
    if grep -qx "$name" <<<"$services"; then
      MCP_SERVICE=$name
      return 0
    fi
  done
  return 1
}

# Whether the current compose file and .env run the admin site (#1682).
admin_enabled() {
  local services
  services=$(compose config --services) || return 1
  grep -qx admin <<<"$services"
}

# Rewrite .env with CAPI_VERSION=$1 and FINANCES_VERSION=$1 (read by compose
# files before #464) and the image lines $2 (#921), keeping every other line.
# The file is replaced atomically and stays private (umask 077).
set_version() {
  local tmp
  tmp=$(umask 077 && mktemp "$ENV_FILE.XXXXXX")
  grep -Ev -e '^CAPI_VERSION=' -e '^FINANCES_VERSION=' -e "$IMAGE_LINES" "$ENV_FILE" >"$tmp" || true
  printf 'CAPI_VERSION=%s\nFINANCES_VERSION=%s\n' "$1" "$1" >>"$tmp"
  if [[ -n ${2:-} ]]; then printf '%s\n' "$2" >>"$tmp"; fi
  mv -f "$tmp" "$ENV_FILE"
}

# Keep the digests of the version just deployed; staging keeps the newest ones.
record_images() {
  [[ -n $images_env ]] || return 0
  mkdir -p "$DIGESTS_DIR"
  printf '%s\n' "$images_env" >"$DIGESTS_DIR/$version"
  if [[ $mode == staging ]]; then
    find "$DIGESTS_DIR" -type f -printf '%T@ %p\n' | sort -rn |
      tail -n +$((STAGING_RECORDS + 1)) | cut -d' ' -f2- | xargs -r rm -f --
  fi
}

# The password of the API's database role `capi_app` (#557), written into
# .env once when the compose file asks for it and kept after that (the
# `migrate` service sets it on the role at every deploy). 64 hex characters.
ensure_app_db_password() {
  local tmp
  grep -q 'APP_DB_PASSWORD' "${COMPOSE_FILES[0]}" || return 0
  [[ -z $(read_env APP_DB_PASSWORD) ]] || return 0
  tmp=$(umask 077 && mktemp "$ENV_FILE.XXXXXX")
  grep -v '^APP_DB_PASSWORD=' "$ENV_FILE" >"$tmp" || true
  printf 'APP_DB_PASSWORD=%s\n' "$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" >>"$tmp"
  mv -f "$tmp" "$ENV_FILE"
  log "generated APP_DB_PASSWORD in $ENV_FILE"
}

# The key that encrypts the most sensitive columns (#569): written into .env
# once when the compose file asks for it, never replaced (a rotation adds a
# new key in front by hand: docs/runbooks/secrets-rotation.md). Losing it
# loses those columns: copy it off the server, never next to the backups.
ensure_data_encryption_keys() {
  local tmp
  grep -q 'DATA_ENCRYPTION_KEYS' "${COMPOSE_FILES[0]}" || return 0
  [[ -z $(read_env DATA_ENCRYPTION_KEYS) ]] || return 0
  tmp=$(umask 077 && mktemp "$ENV_FILE.XXXXXX")
  grep -v '^DATA_ENCRYPTION_KEYS=' "$ENV_FILE" >"$tmp" || true
  printf 'DATA_ENCRYPTION_KEYS=k%s:%s\n' "$(date -u +%Y%m%d)" \
    "$(head -c 32 /dev/urandom | base64 | tr -d '\n')" >>"$tmp"
  mv -f "$tmp" "$ENV_FILE"
  log "generated DATA_ENCRYPTION_KEYS in $ENV_FILE: copy it off the server (docs/runbooks/secrets-rotation.md)"
}

# Container logs go to journald (#760), which the infra repo limits to 90 days
# for the whole host. Warn when the host sets no time limit: the logs, with
# client IPs, would stay until journald runs out of room.
check_log_retention() {
  grep -q 'driver: journald' "${COMPOSE_FILES[0]}" || return 0
  command -v systemd-analyze >/dev/null 2>&1 || return 0
  if ! systemd-analyze cat-config systemd/journald.conf 2>/dev/null |
    grep -Eq '^MaxRetentionSec=[1-9]'; then
    log "warning: journald sets no MaxRetentionSec, container logs have no time limit (#760, infra repo)"
  fi
}

# compose_policy — the policy check (#918) on the installed compose files,
# every profile on; non-zero when it refuses them.
compose_policy() {
  local check
  if [[ -f $COMPOSE_POLICY_SYSTEM ]]; then
    check=$COMPOSE_POLICY_SYSTEM
  elif [[ -f $SCRIPT_DIR/check-compose-policy.sh ]]; then
    check=$SCRIPT_DIR/check-compose-policy.sh
  else
    log "warning: no compose policy check installed (#918): $COMPOSE_POLICY_SYSTEM or next to $0"
    return 0
  fi
  bash "$check" -- "${file_args[@]}"
}

healthy() {
  timeout 15 docker compose "${compose_args[@]}" exec -T web node -e \
    "fetch('$HEALTH_URL').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1 || return 1
  if [[ $with_admin == true ]]; then
    # From inside the container, so the check names the tailnet itself, like
    # the compose healthcheck: the admin site answers 404 to a request with no
    # edge once EDGE_HEADER_REQUIRED is true (#1749).
    timeout 15 docker compose "${compose_args[@]}" exec -T admin node -e \
      "fetch('$HEALTH_URL',{headers:{'x-capi-edge':'tailnet'}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
      >/dev/null 2>&1 || return 1
  fi
  if [[ $with_mcp == true ]]; then
    timeout 15 docker compose "${compose_args[@]}" exec -T "$MCP_SERVICE" node -e \
      "fetch('$MCP_HEALTH_URL').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
      >/dev/null 2>&1 || return 1
  fi
}

wait_healthy() {
  local i
  for ((i = 1; i <= HEALTH_RETRIES; i++)); do
    if healthy; then
      log "healthy after $i check(s)"
      return 0
    fi
    sleep "$HEALTH_INTERVAL"
  done
  log "still unhealthy after $HEALTH_RETRIES checks"
  return 1
}

previous=$(read_version)
previous_images=$(grep -E "$IMAGE_LINES" "$ENV_FILE" || true)
# A version already deployed runs what it ran then.
images_env=$given_images
# Staging rebuilds a commit on a manual run (reset of the demo data): there the
# new build wins. A release is built once.
if [[ -f $DIGESTS_DIR/$version && ! ($mode == staging && -n $given_images) ]]; then
  images_env=$(<"$DIGESTS_DIR/$version")
  if [[ -n $given_images &&
    $(grep '^CAPI_IMAGE_' <<<"$given_images" | sort) != "$(grep '^CAPI_IMAGE_' <<<"$images_env" | sort)" ]]; then
    log "the images built for $version are not the ones deployed before ($DIGESTS_DIR/$version): refused"
    exit 1
  fi
fi
previous_project=$(compose_project)
use_project "$previous_project"
compose_backups=()
changed=false
started=false
with_mcp=false
with_admin=false
# The project changes with this release (and the one it replaces was stopped).
moving=false
moved=false

# Put back the previous compose file and version. When containers were
# (re)started, bring the previous version back up too. Always exits 1.
rollback() {
  log "FAILED: $1"
  if [[ $changed == true ]]; then
    local backup
    if [[ $moved == true ]]; then
      # Migrations or `up` started the new project's database: stop it (with
      # the new compose files, before they are put back) before the previous
      # project starts again on the same volume. Never -v.
      log "stopping $PROJECT before $previous_project starts again"
      if ! compose down --remove-orphans; then
        log "could not stop $PROJECT: manual action needed (never two databases on one volume)"
        log "deploy of $version failed (running: none)"
        exit 1
      fi
    fi
    for backup in "${compose_backups[@]}"; do
      mv -f "$backup" "${backup%.prev}"
    done
    if [[ -n $previous_project ]]; then use_project "$previous_project"; fi
    if [[ -n $previous ]]; then
      set_version "$previous" "$previous_images"
      log "restored CAPI_VERSION=$previous"
    fi
    # The previous compose file may not have the adapter or the admin site.
    with_mcp=false
    if mcp_enabled 2>/dev/null; then with_mcp=true; fi
    with_admin=false
    if admin_enabled 2>/dev/null; then with_admin=true; fi
  fi
  if [[ $started == true ]]; then
    if [[ -z $previous ]]; then
      log "no previous version to roll back to; leaving the stack as is"
    elif compose up -d --remove-orphans && wait_healthy; then
      log "rolled back to $previous"
    else
      log "rollback to $previous is unhealthy too: manual action needed"
    fi
  fi
  log "deploy of $version failed (running: ${previous:-none})"
  exit 1
}

log "deploying $version${previous_project:+ to $previous_project} (current: ${previous:-none})"

changed=true
for i in "${!sources[@]}"; do
  target=${COMPOSE_FILES[$i]}
  if [[ -f $target ]]; then
    cp -p "$target" "$target.prev"
    compose_backups+=("$target.prev")
  fi
  cp "${sources[$i]}" "$target.tmp"
  mv -f "$target.tmp" "$target"
done
set_version "$version" "$images_env"
if [[ -z $images_env ]]; then
  log "warning: no digests for $version, its images are pulled by tag (#921)"
fi
ensure_app_db_password
ensure_data_encryption_keys
check_log_retention

docker compose "${file_args[@]}" config --quiet || rollback "invalid compose configuration"
# Migrations and seeds run as the database owner in the `migrate` service
# (#557), or in `api` with a compose file from before it.
db_service=api
if grep -q '^  migrate:' "${COMPOSE_FILES[0]}"; then db_service=migrate; fi
project=$(compose_project)
[[ -n $project ]] || rollback "the compose files name no project"
if [[ $mode == staging && $project != *-staging ]]; then
  rollback "staging runs only in a project named *-staging, not $project"
elif [[ $mode == production && $project == *-staging ]]; then
  rollback "production never runs in a staging project ($project)"
fi
if [[ -n $previous_project && $project != "$previous_project" ]]; then
  moving=true
  # The new project must open the database the old one used, never a new
  # empty volume: DB_VOLUME (.env) names it and it must already exist.
  db_volume=$(read_env DB_VOLUME)
  [[ -n $db_volume ]] || rollback "the project changes ($previous_project → $project): set DB_VOLUME in .env to the volume in use"
  docker volume inspect "$db_volume" >/dev/null 2>&1 ||
    rollback "the project changes ($previous_project → $project) but the volume $db_volume does not exist"
  log "moving from project $previous_project to $project (volume $db_volume kept)"
fi
use_project "$project"
compose_policy || rollback "the compose policy refuses this configuration (#918)"

if [[ $mode == staging ]]; then
  # The override replaces the aliases (`!override`): a Compose that merged the
  # two lists instead would put staging behind Caddy's production upstream.
  config=$(compose config) || rollback "invalid compose configuration"
  for alias in "${PRODUCTION_WEB_ALIASES[@]}"; do
    if grep -Eq "^[[:space:]]*- ${alias}\$" <<<"$config"; then
      rollback "the staging configuration keeps a production alias ($alias)"
    fi
  done
  if mcp_enabled; then
    rollback "the remote MCP adapter never runs on staging: empty COMPOSE_PROFILES in .env"
  fi
fi

# The database too (#754): its image (capi-db, pgaudit) has a tag of its own
# that moves with the base image's fixes; a new one recreates `db` when the
# migrations start it.
images=(db api web)
if mcp_enabled; then
  # The adapter refuses to start with the switch off: say so now rather than
  # after a restart loop and a failed health check.
  [[ $(read_env REMOTE_MCP_ENABLED) == true ]] ||
    rollback "the remote-mcp profile is on (COMPOSE_PROFILES) but REMOTE_MCP_ENABLED is not true"
  with_mcp=true
  images+=("$MCP_SERVICE")
  log "remote MCP adapter on"
fi
# The same image as `web`: nothing more to pull.
if admin_enabled; then
  with_admin=true
  log "admin site on"
fi

log "pulling images"
compose pull "${images[@]}" || rollback "docker compose pull"

if [[ $moving == true ]]; then
  # Before anything starts the new project's database: never two Postgres on
  # one volume. `down` keeps the volumes (never -v).
  log "stopping $previous_project"
  started=true
  docker compose -p "$previous_project" down || rollback "docker compose -p $previous_project down"
  moved=true
fi

log "running migrations"
compose run --rm -T "$db_service" node dist/database/migrate.js || rollback "migrations"

log "seeding reference data"
compose run --rm -T "$db_service" node dist/database/seed.js || rollback "seed"

if [[ $mode == staging ]]; then
  # One transaction: a failure leaves the previous data in place.
  if [[ $reset_demo == true ]]; then
    log "resetting the demo data"
    compose run --rm -T "$db_service" node dist/database/seed-demo.js --reset || rollback "demo data"
  else
    log "demo data on an empty database, existing data kept"
    compose run --rm -T "$db_service" node dist/database/seed-demo.js --if-empty || rollback "demo data"
  fi
fi

log "starting $version"
started=true
compose up -d --remove-orphans || rollback "docker compose up"

if [[ $with_mcp == true ]]; then
  log "waiting for $HEALTH_URL and $MCP_HEALTH_URL"
else
  log "waiting for $HEALTH_URL"
fi
wait_healthy || rollback "health check"
record_images

for backup in "${compose_backups[@]}"; do
  rm -f "$backup"
done
# Staging pulls an image per commit of main: left alone they fill the server's
# disk (it was full on 2026-12-23). Keeps this version and the previous one,
# found by their tag or, pulled by digest (#921), by their digest;
# `docker rmi` without -f refuses an image a container still uses, and a
# failure here never fails the deploy.
remove_old_staging_images() {
  local kept old
  kept=$(printf '%s\n%s\n' "$images_env" "$previous_images" | grep -o 'sha256:[0-9a-f]*$' || true)
  old=$(docker image ls --digests --format '{{.Repository}} {{.Tag}} {{.Digest}}' 2>/dev/null |
    awk -v version="$version" -v previous="$previous" -v kept="$kept" '
      BEGIN { split(kept, list, "\n"); for (i in list) keep[list[i]] = 1 }
      $1 !~ /\/capi-(api|web|mcp)$/ || $3 in keep { next }
      $2 ~ /^sha-[0-9a-f]+$/ { if ($2 != version && $2 != previous) print $1 ":" $2; next }
      $2 == "<none>" && $3 ~ /^sha256:/ { print $1 "@" $3 }' || true)
  [[ -n $old ]] || return 0
  log "removing $(wc -l <<<"$old") old staging image(s)"
  xargs -r docker rmi <<<"$old" >/dev/null 2>&1 || true
}
if [[ $mode == staging ]]; then
  remove_old_staging_images
fi

log "deployed $version${PROJECT:+ to $PROJECT} (previous: ${previous:-none})"
