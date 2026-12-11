#!/usr/bin/env bash
# Pull request previews on the server (#599, docs/runbooks/previews.md).
#
#   preview.sh sync       deploy the latest images of the open pull requests,
#                         remove every other preview, apply the settings
#   preview.sh apply      apply what the panel asked (#608, #630): settings,
#                         and a merge of a pull request waiting for review
#                         (the capi-previews-apply.path unit)
#   preview.sh remove N   remove the preview of pull request N
#
# Pull-based on purpose. The capi-previews systemd timer runs `sync` every two
# minutes as `deploy`: it reads the open pull requests from GitHub's public API
# and pulls the images the Preview workflow pushed for their latest commit
# (ghcr.io/gregoirebdn/capi-{api,web}:pr-<n>-<commit>). No workflow holds a
# key to the server and nothing on GitHub chooses what runs here: this script
# and the compose files are installed from main by the staging deploy; a pull
# request only brings images, run as the same hardened containers as
# production, with demo data only.
#
# A preview is the compose project capi-pr-<n> in $PREVIEWS_DIR/pr-<n>, with
# docker-compose.prod.yml, the docker-compose.preview.yml override and an
# `.env` written here once (its own database password and JWT secret). Only
# pull requests from this repository (never a fork) updated in the last
# MAX_AGE_DAYS days get one, the most recently updated first, at most
# MAX_PREVIEWS at once. A pull request whose images are not pushed yet keeps
# its running preview, or gets none. Closed, merged, stale or extra previews
# are removed with their volume, and so is a volume left without its
# preview's directory. A failed deploy stops that preview (its data
# is kept) and the next run tries again. Every run then removes the
# preview images (pr-* tags of IMAGES) that no preview runs any more: a
# removed preview's, an older commit's, a failed deploy's (infra #34).
#
# Settings (#608): the panel (deploy/preview-panel, capi-previews.gbodin.cloud)
# has no Docker access. It writes what the owner asks, one JSON file per pull
# request, in $PREVIEWS_DIR/requests; `apply` reads each one, keeps only the
# allow-listed settings below and applies them. Nothing else in a preview's
# `.env` can be changed from there: never a database, a secret or an address.
#
#   look        one of LOOKS           the web's APP_ENVIRONMENT (the look only)
#   autoSignIn  true | false           DEMO_AUTO_SIGN_IN, the demo sign-in
#   reset       a short id             new id = seed-demo --reset (fresh data)
#
# Merge (#630): the card of a pull request waiting for the owner (a label of
# REVIEW_LABELS, not a draft) offers « Fusionner ». The panel writes
#
#   merge       { id, sha, client }    the tested commit and the tailnet address
#                                      of the device that asked, given by Caddy
#
# and `apply` asks GitHub once per id, only when `tailscale whois` names
# OWNER_LOGIN for that address and the sha is still the running one:
# enablePullRequestAutoMerge (squash, expectedHeadOid = that sha), so a push
# after the test is refused and the required checks still gate the merge. The
# token is the owner's, in $PREVIEWS_DIR/github.env (mode 600, read here only):
#
#   GITHUB_TOKEN=…              fine-grained, this repository, pull requests
#                               and contents read/write
#   GITHUB_TOKEN_EXPIRES=YYYY-MM-DD   shown on the panel a month ahead
#   PREVIEW_OWNER_LOGIN=…       the owner's tailnet login (tailscale whois)
#
# No file, no login or no `tailscale`: every merge is refused (fail closed).
# « Corriger » is a link only: the Claude thread named in the pull request's
# body (THREAD_LINK_PATTERN), or the pull request itself.
#
# How to test (#644): the list items of the body's TEST_HEADING section
# become the preview's `steps` in the index, plain text, at most 8 of 200
# characters; a step may start with a path in backticks (`/comptes`), opened
# on the preview. The panel shows them on « 🧪 Tester ».
#
# Its name for the owner: the body's SUMMARY_HEADING section, a short title on
# its first line (at most 80 characters) and a sentence after it (200), plain
# text, become the preview's `title` and `summary`. With no such section, the
# pull request's title without its conventional commit type.
#
# Every run writes $PREVIEWS_DIR/public/index.json, the previews with their
# title, labels, settings and state, read by the panel and the gbodin.cloud
# portal: `building` (images being built, from the image workflow's runs),
# `build-failed`, `starting` (being deployed), `up` (`updating` while a newer
# commit builds), `failed` (its deploy) and `removing` (pull request closed).
# Pull requests labelled `visuel` take the preview slots first.
#
# Logs go to stdout (the journal): pull request numbers, image tags and
# outcomes only, never a token, an address or a login.
set -euo pipefail

# --- Capi's own settings (one block, ready to become a per-project
# preview.conf when the engine moves to the infra repository, infra #21) ---

PREVIEWS_DIR=${PREVIEWS_DIR:-/srv/capi-previews}
REPO=${PREVIEW_REPO:-GregoireBDN/capi}
REGISTRY=${PREVIEW_REGISTRY:-ghcr.io/gregoirebdn}
# The images of a preview, under $REGISTRY, tagged pr-<n>-<short commit>.
IMAGES=${PREVIEW_IMAGES:-capi-api capi-web}
DOMAIN=${PREVIEW_DOMAIN:-gbodin.cloud}
MAX_PREVIEWS=${MAX_PREVIEWS:-3}
MAX_AGE_DAYS=${MAX_AGE_DAYS:-7}
MEM_LIMIT=${PREVIEW_MEM_LIMIT:-384m}
DB_MEM_LIMIT=${PREVIEW_DB_MEM_LIMIT:-256m}
HEALTH_RETRIES=${HEALTH_RETRIES:-36}
HEALTH_INTERVAL=${HEALTH_INTERVAL:-5}
HEALTH_URL=http://localhost:3000/api/health
COMPOSE_FILES=(docker-compose.prod.yml docker-compose.preview.yml)
REQUESTS_DIR=$PREVIEWS_DIR/requests
PUBLIC_DIR=$PREVIEWS_DIR/public
# Titles and labels of the open pull requests, kept between runs for the index.
PULLS_META=$PREVIEWS_DIR/.pulls.json
PANEL_FILES=(preview-panel/compose.yml preview-panel/server.mjs preview-panel/panel.css)
# Aliases a preview's `web` must never have on a network Caddy reads.
FORBIDDEN_ALIASES=(capi-web finances-web capi-staging-web finances-staging-web)
# The previews' own Docker network (#923), shared with Caddy and the panel
# only, created on the server (external). A preview's `.env` and the panel get
# its name as PREVIEW_NETWORK.
NETWORK=${PREVIEW_NETWORK:-previews}
# The network production shares with Caddy: no preview may join it, so a pull
# request's code never reaches production's containers without Caddy.
SHARED_NETWORK=${PREVIEW_SHARED_NETWORK:-proxy}
# Labels of the pull requests that wait for the owner: their card can merge (#630).
REVIEW_LABELS=${PREVIEW_REVIEW_LABELS:-visuel,à-valider}
# The Claude thread link of a pull request's body (« Corriger »), kept only
# when it matches in full.
THREAD_LINK_PATTERN=${PREVIEW_THREAD_LINK_PATTERN:-'^https://claude\.ai/code/project/[A-Za-z0-9_]+\?thread=[A-Za-z0-9_]+$'}
# The workflow that builds a pull request's images: its runs say which
# previews are still being built.
PREVIEW_WORKFLOW=${PREVIEW_WORKFLOW:-preview.yml}
# The heading of the pull request body's section that says how to test it.
TEST_HEADING=${PREVIEW_TEST_HEADING:-À tester}
# The heading of the section that names it for the owner: a short title, then
# a sentence, in the owner's language (the pull request's own title stays as is).
SUMMARY_HEADING=${PREVIEW_SUMMARY_HEADING:-Aperçu}
# The looks a preview can take (its web's APP_ENVIRONMENT, never its data),
# `value=label` separated by commas, in the panel's order, and the one a new
# preview takes. Capi's previews all look like a local server (« Dév », #581):
# the staging server alone looks like staging, production alone like
# production (owner's choice), so the panel offers no choice (one look).
LOOKS=${PREVIEW_LOOKS:-local=💻 Dév}
DEFAULT_LOOK=${PREVIEW_DEFAULT_LOOK:-local}
# The compose policy check (#918) the server's root installed, from the infra
# repo; when it is missing, the one installed next to this script.
COMPOSE_POLICY_SYSTEM=${PREVIEW_COMPOSE_POLICY:-/usr/local/lib/capi/check-compose-policy.sh}
# --- end of Capi's settings ---

GITHUB_API=${PREVIEW_GITHUB_API:-https://api.github.com}
# GitHub's answers and their ETags, kept between runs (conditional requests).
CACHE_DIR=$PREVIEWS_DIR/.cache
# The open pull requests whose images are being built (or failed to build),
# written by `sync` for the index: {"<number>": {"state", "since"}}.
BUILDS=$PREVIEWS_DIR/.builds.json
# The owner's token and login for merges (#630): mode 600, read by `apply` only.
GITHUB_ENV_FILE=$PREVIEWS_DIR/github.env
# A merge token expiring within this many days is shown on the panel.
TOKEN_WARN_DAYS=${PREVIEW_TOKEN_WARN_DAYS:-31}
# Seconds the timer waits after a sync before the next one (its
# OnUnitInactiveSec), written to the index so the panel can tell when the
# list next updates (#663). Set both together.
SYNC_EVERY=${PREVIEW_SYNC_EVERY:-30}
# When this sync looked at GitHub (set by `sync`); kept from the previous
# index by the other commands.
CHECKED_AT=

log() { printf '[preview %s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

usage() {
  echo "usage: $0 sync | apply | remove <pull request number>" >&2
  exit 2
}

valid_number() { [[ $1 =~ ^[1-9][0-9]{0,5}$ ]]; }

# github_get NAME PATH — a GET on GitHub's public API, without a token. The
# answer and its ETag are kept in $CACHE_DIR/NAME.*: an unchanged answer
# (304) is read from there and does not count against the hourly limit, so
# `sync` can run every 30 seconds.
github_get() {
  local name=$1 path=$2 body=$CACHE_DIR/$1.json etag=$CACHE_DIR/$1.etag tmp headers status
  local args=(-sS --max-time 30 -H 'Accept: application/vnd.github+json')
  mkdir -p "$CACHE_DIR"
  if [[ -s $body ]] && grep -Eqx '(W/)?"[0-9A-Za-z]{1,128}"' "$etag" 2>/dev/null; then
    args+=(-H "If-None-Match: $(cat "$etag")")
  fi
  tmp=$(mktemp "$CACHE_DIR/.$name.XXXXXX")
  headers=$(mktemp "$CACHE_DIR/.$name.headers.XXXXXX")
  status=$(curl "${args[@]}" -o "$tmp" -D "$headers" -w '%{http_code}' "$GITHUB_API$path") || status=000
  case $status in
    200)
      tr -d '\r' <"$headers" | sed -n 's/^[Ee][Tt][Aa][Gg]: *//p' | tail -n 1 >"$etag"
      mv -f "$tmp" "$body"
      ;;
    304) rm -f "$tmp" ;;
    *)
      rm -f "$tmp" "$headers"
      return 1
      ;;
  esac
  rm -f "$headers"
  cat "$body"
}

# Open pull requests worth a preview, one line each, those labelled `visuel`
# first, then the most recently updated: `<number> <head commit>`. Their
# titles and labels go to $PULLS_META. PREVIEW_PULLS_FILE replaces the API
# (tests).
open_pulls() {
  local json
  if [[ -n ${PREVIEW_PULLS_FILE:-} ]]; then
    json=$(cat "$PREVIEW_PULLS_FILE")
  else
    json=$(github_get pulls "/repos/$REPO/pulls?state=open&per_page=100")
  fi
  REPO=$REPO MAX_AGE_DAYS=$MAX_AGE_DAYS META=$PULLS_META THREAD_LINK_PATTERN=$THREAD_LINK_PATTERN \
    TEST_HEADING=$TEST_HEADING SUMMARY_HEADING=$SUMMARY_HEADING python3 -I -c '
import datetime, json, os, re, sys
repo = os.environ["REPO"].lower()
meta = {}
limit = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=int(os.environ["MAX_AGE_DAYS"]))
rows = []
def heading_of(name):
    return re.compile(r"^##[ \t]*" + re.escape(name) + r"[ \t]*(?:\n|\Z)", re.M | re.I)
heading = heading_of(os.environ["TEST_HEADING"])
summary_heading = heading_of(os.environ["SUMMARY_HEADING"])
item = re.compile(r"^[ \t]*(?:[0-9]{1,2}[.)]|[-*+])[ \t]+(?:\[[ xX]\][ \t]+)?(.+)", re.M)
path = re.compile(r"^\x60(/[A-Za-z0-9/_.~?=&%-]{0,100})\x60[ \t]*")
# A section of the body, up to the next heading, comments dropped.
def section_of(body, start):
    section = body[start.end():]
    end = re.search(r"^#{1,2}[ \t]", section, re.M)
    return re.sub(r"<!--.*?(-->|$)", "", section[: end.start() if end else None], flags=re.S)
def plain(text):
    text = re.sub(r"<[^>]*>", "", text)
    return " ".join(re.sub(r"\*\*|__|\x60", "", text).split())
# The steps of the body'"'"'s test section: list items, comments and HTML dropped,
# plain text; an optional leading path in backticks, kept apart.
def steps(body):
    start = heading.search(body)
    if not start:
        return []
    section = section_of(body, start)
    out = []
    for m in item.finditer(section):
        text = m.group(1).strip()
        link = path.match(text)
        where = link.group(1) if link else ""
        text = text[link.end():] if link else text
        text = plain(text)[:200]
        if text:
            out.append({"text": text, "path": where})
        if len(out) == 8:
            break
    return out
# The owner'"'"'s name for it: the summary section'"'"'s first line is a short title,
# the lines after it one sentence. Else the pull request'"'"'s title without its
# conventional commit type (« feat(web): »).
def named(body, title):
    start = summary_heading.search(body)
    lines = [plain(re.sub(r"^[ \t]*(?:[-*+]|#+)[ \t]+", "", l)) for l in section_of(body, start).splitlines()] if start else []
    lines = [l for l in lines if l]
    if lines:
        return lines[0][:80], " ".join(lines[1:])[:200]
    short = re.sub(r"^[a-z]+(?:\([^)]{0,40}\))?!?:[ \t]*", "", title)
    return (short[:1].upper() + short[1:] or title)[:200], ""
try:
    pulls = json.load(sys.stdin)
except ValueError:
    sys.exit("the pull request list is not JSON")
for pr in pulls:
    head = pr.get("head") or {}
    if ((head.get("repo") or {}).get("full_name") or "").lower() != repo:
        continue
    updated = datetime.datetime.fromisoformat(pr["updated_at"].replace("Z", "+00:00"))
    sha = head.get("sha") or ""
    if updated < limit or not re.fullmatch(r"[0-9a-f]{40}", sha):
        continue
    labels = [str(l.get("name", ""))[:50] for l in pr.get("labels") or [] if isinstance(l, dict)]
    visual = "visuel" in labels
    rows.append((visual, updated, int(pr["number"]), sha))
    # The Claude thread that opened it, from the attribution line of its body.
    link = re.search(r"\[project thread\]\((https://[^)\s]{1,300})\)", str(pr.get("body") or ""))
    thread = link.group(1) if link and re.fullmatch(os.environ["THREAD_LINK_PATTERN"], link.group(1)) else ""
    title, summary = named(str(pr.get("body") or ""), str(pr.get("title") or "")[:200])
    meta[str(int(pr["number"]))] = {
        "title": title,
        "summary": summary,
        "labels": labels[:10],
        "draft": pr.get("draft") is True,
        "sha": sha,
        "thread": thread,
        "steps": steps(str(pr.get("body") or "")),
    }
tmp = os.environ["META"] + ".tmp"
with open(tmp, "w") as f:
    json.dump(meta, f)
os.replace(tmp, os.environ["META"])
for visual, updated, number, sha in sorted(rows, reverse=True):
    print(number, sha)
' <<<"$json"
}

image_exists() {
  local image
  for image in $IMAGES; do
    docker manifest inspect "$REGISTRY/$image:$1" >/dev/null 2>&1 || return 1
  done
}

# prune_images — removes this host's preview images that no preview runs
# (infra #33, #34): those of a removed preview, of a commit replaced by a
# newer one, of a failed deploy. Only `pr-<n>-<commit>` tags of $IMAGES are
# looked at, so staging (`sha-…`) and production (`v…`) images never are; an
# image a container still uses is refused by docker and kept. Never fails:
# what is left is tried again on the next run.
prune_images() {
  local dir n version keep=' ' image refs ref removed=0 kept=0
  for dir in "$PREVIEWS_DIR"/pr-*; do
    [[ -d $dir ]] || continue
    n=${dir##*/pr-}
    valid_number "$n" || continue
    version=$(running_version "$n")
    [[ -z $version ]] || keep+="$version "
  done
  for image in $IMAGES; do
    if ! refs=$(docker image ls --format '{{.Repository}}:{{.Tag}}' "$REGISTRY/$image" 2>/dev/null); then
      log "could not list the $image images"
      continue
    fi
    while read -r ref; do
      [[ $ref == "$REGISTRY/$image:"* ]] || continue
      version=${ref##*:}
      [[ $version =~ ^pr-[1-9][0-9]{0,5}-[0-9a-f]{7,40}$ && $keep != *" $version "* ]] || continue
      if docker image rm "$ref" >/dev/null 2>&1; then
        removed=$((removed + 1))
      else
        kept=$((kept + 1))
      fi
    done <<<"$refs"
  done
  ((removed == 0)) || log "removed $removed preview image(s)"
  ((kept == 0)) || log "could not remove $kept preview image(s); next run tries again"
  return 0
}

# The image tag a preview runs, empty when there is none.
running_version() {
  sed -n 's/^CAPI_VERSION=//p' "$PREVIEWS_DIR/pr-$1/.env" 2>/dev/null | tail -n 1 || true
}

# The image tag whose deploy last failed, empty when none: it is not tried
# again until the pull request gets a new commit.
failed_version() {
  cat "$PREVIEWS_DIR/pr-$1/.failed" 2>/dev/null || true
}

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# compose_policy COMPOSE-ARGS... — the policy check (#918) on that
# configuration, in the current directory, every profile on: no privileged
# container, host namespace, added capability, bind mount (but the panel's
# own files) or Docker socket. Non-zero when it refuses it.
compose_policy() {
  local check
  if [[ -f $COMPOSE_POLICY_SYSTEM ]]; then
    check=$COMPOSE_POLICY_SYSTEM
  elif [[ -f $SCRIPT_DIR/check-compose-policy.sh ]]; then
    check=$SCRIPT_DIR/check-compose-policy.sh
  else
    log "warning: no compose policy check installed (#918)"
    return 0
  fi
  bash "$check" "$@"
}

compose_in() {
  local n=$1 version
  shift
  # A stopped preview (failed deploy) has an empty CAPI_VERSION in its .env,
  # which the compose files require: a placeholder lets `down` and `config`
  # still read them (#608). Nothing is pulled or started with it.
  version=$(running_version "$n")
  (cd "$PREVIEWS_DIR/pr-$n" && CAPI_VERSION=${version:-stopped} FINANCES_VERSION=${version:-stopped} \
    docker compose -p "capi-pr-$n" -f "${COMPOSE_FILES[0]}" -f "${COMPOSE_FILES[1]}" "$@")
}

# write_env N VERSION — the preview's .env: secrets made once, version updated.
write_env() {
  local n=$1 version=$2 env=$PREVIEWS_DIR/pr-$1/.env tmp
  if [[ ! -f $env ]]; then
    (
      umask 077
      cat >"$env" <<EOF
PREVIEW_NUMBER=$n
DB_VOLUME=capi-pr-${n}_db_data
POSTGRES_USER=capi
POSTGRES_PASSWORD=$(openssl rand -hex 32)
APP_DB_PASSWORD=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 32)
APP_URL=https://capi-pr-$n.$DOMAIN
WEBAUTHN_RP_ID=
WEBAUTHN_ORIGIN=
TRUSTED_PROXIES=loopback,uniquelocal
WEB_TRUSTED_PROXIES=caddy
APP_MEM_LIMIT=$MEM_LIMIT
DB_MEM_LIMIT=$DB_MEM_LIMIT
COMPOSE_PROFILES=
PREVIEW_APP_ENVIRONMENT=$DEFAULT_LOOK
PREVIEW_AUTO_SIGN_IN=true
EOF
    )
  fi
  tmp=$(umask 077 && mktemp "$env.XXXXXX")
  grep -v -e '^CAPI_VERSION=' -e '^FINANCES_VERSION=' -e '^PREVIEW_NETWORK=' "$env" >"$tmp" || true
  # The API's database role (#557), for a preview made before it.
  if ! grep -q '^APP_DB_PASSWORD=' "$tmp"; then
    printf 'APP_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" >>"$tmp"
  fi
  # The database's memory limit (#924), for a preview made before it.
  if ! grep -q '^DB_MEM_LIMIT=' "$tmp"; then
    printf 'DB_MEM_LIMIT=%s\n' "$DB_MEM_LIMIT" >>"$tmp"
  fi
  printf 'CAPI_VERSION=%s\nFINANCES_VERSION=%s\nPREVIEW_NETWORK=%s\n' "$version" "$version" "$NETWORK" >>"$tmp"
  mv -f "$tmp" "$env"
}

healthy() {
  compose_in "$1" exec -T web node -e \
    "fetch('$HEALTH_URL',{signal:AbortSignal.timeout(10000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1
}

# on_shared_network — whether the compose configuration on stdin declares
# $SHARED_NETWORK (a top-level network by that name or key): `config` lists
# only the networks a service joins.
on_shared_network() {
  awk -v net="$SHARED_NETWORK" '
    /^networks:/ { top = 1; next }
    /^[^ #]/ { top = 0 }
    top && $0 ~ "^  " net ":" { found = 1 }
    top && $1 == "name:" && $2 == net { found = 1 }
    END { exit !found }'
}

# install_compose_files N — main's compose files into the preview's folder.
install_compose_files() {
  local dir=$PREVIEWS_DIR/pr-$1 i
  for i in "${COMPOSE_FILES[@]}"; do
    cp "$PREVIEWS_DIR/$i" "$dir/$i.tmp"
    mv -f "$dir/$i.tmp" "$dir/$i"
  done
}

# deploy N VERSION — returns non-zero (and stops the preview) on failure.
deploy() {
  local n=$1 version=$2 dir=$PREVIEWS_DIR/pr-$1 config alias services db_service
  log "pr-$n: deploying $version (was: $(running_version "$n" || true))"
  mkdir -p "$dir"
  install_compose_files "$n"
  write_env "$n" "$version"
  settings_to_env "$n" || true

  if ! config=$(compose_in "$n" config); then
    log "pr-$n: invalid compose configuration"
    return 1
  fi
  for alias in "${FORBIDDEN_ALIASES[@]}"; do
    if grep -Eq "^[[:space:]]*- ${alias}\$" <<<"$config"; then
      log "pr-$n: refused, web would answer as $alias"
      return 1
    fi
  done
  if on_shared_network <<<"$config"; then
    log "pr-$n: refused, it would join the $SHARED_NETWORK network (#923)"
    return 1
  fi
  if ! (cd "$dir" && CAPI_VERSION=$version FINANCES_VERSION=$version \
    compose_policy -- -p "capi-pr-$n" -f "${COMPOSE_FILES[0]}" -f "${COMPOSE_FILES[1]}"); then
    log "pr-$n: refused by the compose policy (#918)"
    return 1
  fi
  services=$(compose_in "$n" config --services)
  if grep -Eqx '(capi|finances)-mcp' <<<"$services"; then
    log "pr-$n: refused, the remote MCP adapter never runs in a preview"
    return 1
  fi

  # Migrations and seeds as the database owner (#557), in `api` before it.
  db_service=api
  if grep -q '^  migrate:' "$dir/${COMPOSE_FILES[0]}"; then db_service=migrate; fi
  if compose_in "$n" pull api web &&
    compose_in "$n" run --rm -T "$db_service" node dist/database/migrate.js &&
    compose_in "$n" run --rm -T "$db_service" node dist/database/seed.js &&
    compose_in "$n" run --rm -T "$db_service" node dist/database/seed-demo.js --if-empty &&
    compose_in "$n" up -d --remove-orphans; then
    for ((i = 1; i <= HEALTH_RETRIES; i++)); do
      if healthy "$n"; then
        log "pr-$n: $version is up at https://capi-pr-$n.$DOMAIN"
        rm -f "$dir/.failed"
        return 0
      fi
      sleep "$HEALTH_INTERVAL"
    done
    log "pr-$n: still unhealthy after $HEALTH_RETRIES checks"
  else
    log "pr-$n: deploy step failed"
  fi
  # Free the memory and remember the failure: the next commit of the pull
  # request is tried, not this one again.
  compose_in "$n" down --remove-orphans || true
  write_env "$n" ""
  echo "$version" >"$dir/.failed"
  return 1
}

remove() {
  local n=$1 dir=$PREVIEWS_DIR/pr-$1
  valid_number "$n" || usage
  log "pr-$n: removing"
  # Without its files, or when they cannot be read, by the project's name:
  # the directory goes below, so a volume left now would never be seen again.
  if ! [[ -f $dir/.env && -f $dir/${COMPOSE_FILES[0]} ]] ||
    ! compose_in "$n" down -v --remove-orphans; then
    docker compose -p "capi-pr-$n" down --remove-orphans
    docker volume rm -f "capi-pr-${n}_db_data" >/dev/null
  fi
  rm -rf -- "$dir"
  rm -f -- "$REQUESTS_DIR/pr-$n.json"
}

# The settings asked for pull request N, checked against the allow-list:
# `<look> <autoSignIn> <reset id> <number of settings dropped>`. A missing or
# unreadable request gives the defaults; an unknown key or value is dropped
# (and counted, never its text).
requested_settings() {
  REQUEST=$REQUESTS_DIR/pr-$1.json LOOKS=$LOOKS DEFAULT_LOOK=$DEFAULT_LOOK python3 -I -c '
import json, os, re
looks = [l.split("=", 1)[0].strip() for l in os.environ["LOOKS"].split(",")]
looks = [l for l in looks if re.fullmatch(r"[a-z][a-z0-9-]{0,19}", l)] or ["staging"]
look = os.environ["DEFAULT_LOOK"] if os.environ["DEFAULT_LOOK"] in looks else looks[0]
auto, reset, dropped = "true", "-", 0
try:
    with open(os.environ["REQUEST"], "rb") as f:
        raw = f.read(4097)
    request = json.loads(raw) if len(raw) <= 4096 else None
except (OSError, ValueError):
    request = {}
if not isinstance(request, dict):
    request, dropped = {}, 1
for key, value in request.items():
    if key == "look" and value in looks:
        look = value
    elif key == "autoSignIn" and isinstance(value, bool):
        auto = "true" if value else "false"
    elif key == "reset" and isinstance(value, str) and re.fullmatch(r"[0-9a-z]{1,32}", value):
        reset = value
    elif key == "merge":
        pass  # read by requested_merge
    else:
        dropped += 1
print(look, auto, reset, dropped)
'
}

# env_value N KEY — a value of the preview's .env.
env_value() {
  sed -n "s/^$2=//p" "$PREVIEWS_DIR/pr-$1/.env" 2>/dev/null | tail -n 1 || true
}

# settings_to_env N — writes the asked look and sign-in to the preview's
# .env; succeeds only when something changed.
settings_to_env() {
  local n=$1 env=$PREVIEWS_DIR/pr-$1/.env look auto reset dropped tmp
  [[ -f $env ]] || return 1
  read -r look auto reset dropped < <(requested_settings "$n")
  if ((dropped)); then
    log "pr-$n: ignored $dropped setting(s) outside the allow-list"
  fi
  if [[ $(env_value "$n" PREVIEW_APP_ENVIRONMENT) == "$look" &&
    $(env_value "$n" PREVIEW_AUTO_SIGN_IN) == "$auto" ]]; then
    return 1
  fi
  tmp=$(umask 077 && mktemp "$env.XXXXXX")
  grep -v -e '^PREVIEW_APP_ENVIRONMENT=' -e '^PREVIEW_AUTO_SIGN_IN=' "$env" >"$tmp" || true
  printf 'PREVIEW_APP_ENVIRONMENT=%s\nPREVIEW_AUTO_SIGN_IN=%s\n' "$look" "$auto" >>"$tmp"
  mv -f "$tmp" "$env"
  log "pr-$n: settings look=$look autoSignIn=$auto"
}

# requested_merge N — the merge asked for pull request N, checked against the
# allow-list: `<id> <sha> <client address>`, or `- - -` when none (a missing,
# unreadable or invalid request asks nothing).
requested_merge() {
  REQUEST=$REQUESTS_DIR/pr-$1.json python3 -I -c '
import ipaddress, json, os, re
out = ["-", "-", "-"]
try:
    with open(os.environ["REQUEST"], "rb") as f:
        raw = f.read(4097)
    request = json.loads(raw) if len(raw) <= 4096 else {}
except (OSError, ValueError):
    request = {}
merge = request.get("merge") if isinstance(request, dict) else None
def tailnet(value):
    try:
        address = ipaddress.ip_address(value)
    except ValueError:
        return False
    return any(address in ipaddress.ip_network(net) for net in ("100.64.0.0/10", "fd7a:115c:a1e0::/48"))
if (
    isinstance(merge, dict)
    and set(merge) == {"id", "sha", "client"}
    and isinstance(merge["id"], str) and re.fullmatch(r"[0-9a-z]{1,32}", merge["id"])
    and isinstance(merge["sha"], str) and re.fullmatch(r"[0-9a-f]{40}", merge["sha"])
):
    # An address that is not the tailnet'"'"'s is passed as "-": refused below.
    client = merge["client"] if isinstance(merge["client"], str) and tailnet(merge["client"]) else "-"
    out = [merge["id"], merge["sha"], client]
elif merge is not None:
    out = ["invalid", "-", "-"]
print(*out)
'
}

# github_env KEY — a value of $GITHUB_ENV_FILE, empty when missing. Read as
# data, never sourced.
github_env() {
  sed -n "s/^$1=//p" "$GITHUB_ENV_FILE" 2>/dev/null | tail -n 1 || true
}

# owner_asked ADDRESS — whether `tailscale whois` names the owner's login for
# that tailnet address. Fails closed: no login set, no address, no tailscale.
owner_asked() {
  local address=$1 owner whois
  owner=${PREVIEW_OWNER_LOGIN:-$(github_env PREVIEW_OWNER_LOGIN)}
  [[ -n $owner && $address != - ]] || return 1
  whois=$(tailscale whois --json "$address" 2>/dev/null) || return 1
  OWNER=$owner python3 -I -c '
import json, os, sys
try:
    login = json.load(sys.stdin)["UserProfile"]["LoginName"]
except (ValueError, KeyError, TypeError):
    sys.exit(1)
sys.exit(0 if isinstance(login, str) and login.lower() == os.environ["OWNER"].lower() else 1)
' <<<"$whois"
}

# graphql BODY_FILE — POSTs a GraphQL request with the owner's token and
# prints the answer. The token goes to curl through its standard input (a
# config), never on a command line, in a file of ours or in a log.
graphql() {
  local token
  token=$(github_env GITHUB_TOKEN)
  [[ -n $token ]] || return 1
  printf 'header = "Authorization: Bearer %s"\n' "$token" |
    curl -sS --max-time 30 -K - -H 'Content-Type: application/json' \
      -H 'Accept: application/vnd.github+json' --data-binary "@$1" "$GITHUB_API/graphql"
}

# merge_outcome N ID OUTCOME — the card's answer, read by write_index.
merge_outcome() {
  printf '{"id": "%s", "outcome": "%s", "at": "%s"}\n' "$2" "$3" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    >"$PREVIEWS_DIR/pr-$1/.merge"
  log "pr-$1: merge $3"
}

# review_sha N — the tested commit of a preview waiting for review: the head
# commit of its pull request when that is the one running, empty when a newer
# commit is pushed, `-` when the pull request does not wait for review.
review_sha() {
  N=$1 META=$PULLS_META VERSION=$(running_version "$1") REVIEW_LABELS=$REVIEW_LABELS python3 -I -c '
import json, os
try:
    with open(os.environ["META"]) as f:
        info = json.load(f).get(os.environ["N"], {})
except (OSError, ValueError, AttributeError):
    info = {}
labels = set(os.environ["REVIEW_LABELS"].split(","))
sha = str(info.get("sha") or "")
review = not info.get("draft") and bool(labels & set(info.get("labels") or []))
if not review:
    print("-")
elif len(sha) == 40 and os.environ["VERSION"].endswith("-" + sha[:7]):
    print(sha)
'
}

# merge N — the merge asked from the panel for pull request N, once per id.
merge() {
  local n=$1 dir=$PREVIEWS_DIR/pr-$1 id sha client body answer done_id tested
  read -r id sha client < <(requested_merge "$n")
  [[ $id != - ]] || return 0
  done_id=$(sed -n 's/^{"id": "\([0-9a-z]*\)".*/\1/p' "$dir/.merge" 2>/dev/null || true)
  [[ $id != "$done_id" ]] || return 0
  if [[ $id == invalid ]]; then
    # Counted, never copied: the next valid request is read as usual.
    [[ $done_id == invalid ]] || merge_outcome "$n" invalid refused
    return 0
  fi
  tested=$(review_sha "$n")
  if [[ $tested == - ]]; then
    merge_outcome "$n" "$id" refused
    return 0
  fi
  if [[ $sha != "$tested" ]]; then
    merge_outcome "$n" "$id" new-commit
    return 0
  fi
  if ! owner_asked "$client"; then
    merge_outcome "$n" "$id" refused
    return 0
  fi
  if [[ -z $(github_env GITHUB_TOKEN) ]]; then
    merge_outcome "$n" "$id" no-token
    return 0
  fi
  # Recorded before GitHub is called: a request is never sent twice, even
  # when this run is stopped halfway.
  merge_outcome "$n" "$id" sending
  body=$(mktemp)
  # The pull request's node id, then auto-merge bound to the tested commit;
  # a pull request already mergeable (clean status) is merged at once, bound
  # to the same commit.
  # shellcheck disable=SC2016 # $o, $p…: GraphQL variables, not the shell's
  OWNER=${REPO%%/*} NAME=${REPO#*/} N=$n python3 -I -c '
import json, os
print(json.dumps({
    "query": "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){id headRefOid state isDraft}}}",
    "variables": {"o": os.environ["OWNER"], "r": os.environ["NAME"], "n": int(os.environ["N"])},
}))' >"$body"
  answer=$(graphql "$body" | SHA=$sha python3 -I -c '
import json, os, sys
try:
    pr = json.load(sys.stdin)["data"]["repository"]["pullRequest"]
except (ValueError, KeyError, TypeError):
    print("failed"); sys.exit()
if not pr or pr.get("state") != "OPEN" or pr.get("isDraft"):
    print("refused")
elif pr.get("headRefOid") != os.environ["SHA"]:
    print("new-commit")
else:
    print("id", pr["id"])
' || echo failed)
  if [[ $answer != "id "* ]]; then
    rm -f "$body"
    merge_outcome "$n" "$id" "$answer"
    return 0
  fi
  # shellcheck disable=SC2016 # $o, $p…: GraphQL variables, not the shell's
  answer=$(PR_ID=${answer#id } SHA=$sha BODY=$body python3 -I -c '
import json, os
mutation = "mutation($p:ID!,$s:GitObjectID!){%s(input:{pullRequestId:$p,mergeMethod:SQUASH,expectedHeadOid:$s}){clientMutationId}}"
for name in ("enablePullRequestAutoMerge", "mergePullRequest"):
    with open(os.environ["BODY"] + "." + name, "w") as f:
        json.dump({"query": mutation % name, "variables": {"p": os.environ["PR_ID"], "s": os.environ["SHA"]}}, f)
' && graphql "$body.enablePullRequestAutoMerge" | python3 -I -c '
import json, sys
try:
    answer = json.load(sys.stdin)
except ValueError:
    print("failed"); sys.exit()
errors = " ".join(str(e.get("message", "")) for e in answer.get("errors") or [] if isinstance(e, dict)).lower()
if not errors and (answer.get("data") or {}).get("enablePullRequestAutoMerge") is not None:
    print("asked")
elif "clean status" in errors:
    print("clean")
elif "head" in errors and ("expected" in errors or "oid" in errors):
    print("new-commit")
else:
    print("failed")
' || echo failed)
  if [[ $answer == clean ]]; then
    answer=$(graphql "$body.mergePullRequest" | python3 -I -c '
import json, sys
try:
    answer = json.load(sys.stdin)
except ValueError:
    print("failed"); sys.exit()
errors = " ".join(str(e.get("message", "")) for e in answer.get("errors") or [] if isinstance(e, dict)).lower()
if not errors and (answer.get("data") or {}).get("mergePullRequest") is not None:
    print("merged")
elif "head" in errors:
    print("new-commit")
else:
    print("failed")
' || echo failed)
  fi
  rm -f "$body" "$body".*
  merge_outcome "$n" "$id" "$answer"
}

# apply — the asked settings of every running preview: the containers whose
# variables changed are recreated, a new reset id reseeds the demo data.
apply() {
  local dir n look auto reset dropped failed=0
  for dir in "$PREVIEWS_DIR"/pr-*; do
    [[ -d $dir ]] || continue
    n=${dir##*/pr-}
    valid_number "$n" || continue
    [[ -n $(running_version "$n") ]] || continue
    if settings_to_env "$n"; then
      # Main's files, as on a deploy: a fix to the override reaches a preview
      # whose pull request has no new commit since.
      install_compose_files "$n"
      compose_in "$n" up -d --no-deps api web || {
        log "pr-$n: could not apply the settings"
        failed=1
      }
    fi
    read -r look auto reset dropped < <(requested_settings "$n")
    if [[ $reset != - && $reset != "$(cat "$dir/.reset" 2>/dev/null || true)" ]]; then
      # Recorded first: a reset that fails is not retried on every run.
      echo "$reset" >"$dir/.reset"
      if compose_in "$n" run --rm -T api node dist/database/seed-demo.js --reset; then
        log "pr-$n: fresh demo data"
      else
        log "pr-$n: demo data reset failed"
        failed=1
      fi
    fi
    merge "$n" || failed=1
  done
  write_index
  return "$failed"
}

# write_index — $PUBLIC_DIR/index.json, the previews on this server for the
# panel and the portal: `previews` (all) and `visual` (labelled `visuel`).
write_index() {
  [[ -d $PUBLIC_DIR ]] || return 0
  PREVIEWS_DIR=$PREVIEWS_DIR PUBLIC_DIR=$PUBLIC_DIR META=$PULLS_META DOMAIN=$DOMAIN REPO=$REPO \
    BUILDS=$BUILDS REVIEW_LABELS=$REVIEW_LABELS TOKEN_EXPIRES=$(github_env GITHUB_TOKEN_EXPIRES) \
    TOKEN_SET=$([[ -n $(github_env GITHUB_TOKEN) ]] && echo 1) TOKEN_WARN_DAYS=$TOKEN_WARN_DAYS \
    THREAD_LINK_PATTERN=$THREAD_LINK_PATTERN CHECKED_AT=$CHECKED_AT SYNC_EVERY=$SYNC_EVERY \
    LOOKS=$LOOKS DEFAULT_LOOK=$DEFAULT_LOOK python3 -I -c '
import datetime, glob, json, os, re
root, domain, repo = os.environ["PREVIEWS_DIR"], os.environ["DOMAIN"], os.environ["REPO"]
# The looks offered on the panel, in order: value and label.
looks = []
for pair in os.environ["LOOKS"].split(","):
    value, _, label = pair.partition("=")
    value, label = value.strip(), " ".join(label.split())[:20]
    if re.fullmatch(r"[a-z][a-z0-9-]{0,19}", value) and value not in [l["value"] for l in looks]:
        looks.append({"value": value, "label": label or value})
values = [l["value"] for l in looks]
default_look = os.environ["DEFAULT_LOOK"] if os.environ["DEFAULT_LOOK"] in values else (values or ["staging"])[0]
review_labels = set(os.environ["REVIEW_LABELS"].split(","))
today = datetime.datetime.now(datetime.timezone.utc).date()
try:
    with open(os.environ["META"]) as f:
        meta = json.load(f)
except (OSError, ValueError):
    meta = {}
try:
    with open(os.environ["BUILDS"]) as f:
        builds = json.load(f)
    if not isinstance(builds, dict):
        builds = {}
except (OSError, ValueError):
    builds = {}
def read(path):
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return ""
def env(text, key):
    values = re.findall(r"^" + key + r"=(.*)$", text, re.M)
    return values[-1] if values else ""
def merge_state(d):
    try:
        with open(os.path.join(d, ".merge")) as f:
            m = json.load(f)
    except (OSError, ValueError):
        return None
    if not isinstance(m, dict):
        return None
    return {k: str(m.get(k, ""))[:40] for k in ("id", "outcome", "at")}
# The merge token: only whether it is set and its expiry date, never itself.
expires = os.environ.get("TOKEN_EXPIRES", "")
try:
    days_left = (datetime.date.fromisoformat(expires) - today).days
except ValueError:
    expires, days_left = "", None
token = {
    "enabled": os.environ.get("TOKEN_SET") == "1" and (days_left is None or days_left >= 0),
    "expires": expires,
    "expiresSoon": days_left is not None and days_left <= int(os.environ["TOKEN_WARN_DAYS"]),
}
# The steps kept by open_pulls, checked again: text and an optional path.
def clean_steps(value):
    out = []
    for step in value if isinstance(value, list) else []:
        if not isinstance(step, dict):
            continue
        text = " ".join(str(step.get("text") or "").split())[:200]
        where = str(step.get("path") or "")
        if not re.fullmatch(r"/[A-Za-z0-9/_.~?=&%-]{0,100}", where):
            where = ""
        if text:
            out.append({"text": text, "path": where})
    return out[:8]
previews = []
for d in glob.glob(os.path.join(root, "pr-*")):
    n = d.rsplit("pr-", 1)[1]
    if not re.fullmatch(r"[1-9][0-9]{0,5}", n) or not os.path.isdir(d):
        continue
    text = read(os.path.join(d, ".env"))
    version = env(text, "CAPI_VERSION")
    # removing (its pull request is closed) > starting (being deployed) >
    # up > failed (its last deploy) > starting (nothing deployed yet).
    if os.path.exists(os.path.join(d, ".removing")):
        state = "removing"
    elif os.path.exists(os.path.join(d, ".deploying")):
        state = "starting"
    else:
        state = "up" if version else ("failed" if read(os.path.join(d, ".failed")) else "starting")
    build = builds.get(n) if isinstance(builds.get(n), dict) else {}
    info = meta.get(n, {})
    labels = info.get("labels", [])
    sha = str(info.get("sha") or "")
    review = not info.get("draft") and bool(review_labels & set(labels))
    # The commit under test: the pull request'"'"'s head, when it is the one running.
    tested = sha if review and len(sha) == 40 and version.endswith("-" + sha[:7]) else ""
    thread = str(info.get("thread") or "")
    if not re.fullmatch(os.environ["THREAD_LINK_PATTERN"], thread):
        thread = ""
    previews.append({
        "number": int(n),
        "label": "#" + n,
        "title": info.get("title") or "Pull request #" + n,
        "summary": str(info.get("summary") or "")[:200],
        "labels": labels,
        "visual": "visuel" in labels,
        "state": state,
        # A newer commit of a running preview whose images are being built.
        "updating": state == "up" and build.get("state") == "building",
        "since": "",
        "version": version,
        "url": "https://capi-pr-%s.%s" % (n, domain),
        "pullUrl": "https://github.com/%s/pull/%s" % (repo, n),
        "review": review,
        "sha": tested,
        "threadUrl": thread,
        "steps": clean_steps(info.get("steps")),
        "merge": merge_state(d),
        "look": env(text, "PREVIEW_APP_ENVIRONMENT") or default_look,
        "autoSignIn": (env(text, "PREVIEW_AUTO_SIGN_IN") or "true") == "true",
        "reset": read(os.path.join(d, ".reset")).strip(),
    })
# Open pull requests with no preview yet, their images being built (or failed).
known = {p["number"] for p in previews}
for n, build in builds.items():
    if not re.fullmatch(r"[1-9][0-9]{0,5}", n) or int(n) in known or not isinstance(build, dict):
        continue
    if build.get("state") not in ("building", "build-failed") or n not in meta:
        continue
    info = meta[n]
    labels = info.get("labels", [])
    previews.append({
        "number": int(n), "label": "#" + n,
        "title": info.get("title") or "Pull request #" + n,
        "summary": str(info.get("summary") or "")[:200],
        "labels": labels, "visual": "visuel" in labels,
        "state": build["state"], "updating": False, "since": str(build.get("since") or "")[:20],
        "version": "", "url": "https://capi-pr-%s.%s" % (n, domain),
        "pullUrl": "https://github.com/%s/pull/%s" % (repo, n),
        "review": False, "sha": "", "threadUrl": "", "merge": None,
        "look": default_look, "autoSignIn": True, "reset": "",
    })
previews.sort(key=lambda p: (not p["visual"], -p["number"]))
# The last sync (#663): this one, or the one the previous index named.
checked = os.environ.get("CHECKED_AT", "")
if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", checked):
    try:
        with open(os.path.join(os.environ["PUBLIC_DIR"], "index.json")) as f:
            checked = str(json.load(f).get("checkedAt") or "")
    except (OSError, ValueError, AttributeError):
        checked = ""
    if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", checked):
        checked = ""
try:
    every = int(os.environ.get("SYNC_EVERY", ""))
except ValueError:
    every = 30
index = {
    "updatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "checkedAt": checked,
    "checkEvery": every,
    "previews": previews,
    "visual": [p for p in previews if p["visual"]],
    "mergeToken": token,
    "looks": looks,
}
tmp = os.path.join(os.environ["PUBLIC_DIR"], ".index.json.tmp")
with open(tmp, "w") as f:
    json.dump(index, f, ensure_ascii=False)
os.chmod(tmp, 0o644)
os.replace(tmp, os.path.join(os.environ["PUBLIC_DIR"], "index.json"))
'
}

# panel — keeps the settings panel running (capi-previews-panel), when its
# files are installed and its .env exists (one-time setup, see the runbook).
panel() {
  local f revision
  [[ -f $PREVIEWS_DIR/panel.env ]] || return 0
  for f in "${PANEL_FILES[@]}"; do
    [[ -f $PREVIEWS_DIR/$f ]] || return 0
  done
  # A new revision of its files (installed by the staging deploy) recreates
  # the container: node reads them once, at start.
  revision=$(cd "$PREVIEWS_DIR" && cat "${PANEL_FILES[@]}" | sha256sum | cut -c1-16)
  # Its only bind mounts: its own two files and the folders it serves and
  # writes (#918).
  local dir=$PREVIEWS_DIR/preview-panel
  if ! (cd "$dir" && PANEL_REVISION=$revision PREVIEW_NETWORK=$NETWORK compose_policy \
    --allow-bind "$dir/server.mjs" --allow-bind "$dir/panel.css" \
    --allow-bind "$PUBLIC_DIR" --allow-bind "$REQUESTS_DIR" \
    -- -p capi-previews-panel --env-file ../panel.env -f compose.yml); then
    log "panel: refused by the compose policy (#918)"
    return 1
  fi
  (cd "$PREVIEWS_DIR/preview-panel" && PANEL_REVISION=$revision PREVIEW_NETWORK=$NETWORK docker compose -p capi-previews-panel \
    --env-file ../panel.env -f compose.yml up -d --remove-orphans --quiet-pull) >/dev/null ||
    { log "panel: could not start"; return 1; }
}

# The pull request numbers of the previews' database volumes on this host.
orphan_volumes() {
  docker volume ls -q --filter name=capi-pr- 2>/dev/null |
    sed -n 's/^capi-pr-\([1-9][0-9]\{0,5\}\)_db_data$/\1/p' || true
}

# builds N:SHA... — writes $BUILDS: which of these pull requests (open, no
# images yet for their head commit) have that commit's image workflow
# queued or running (`building`, with its start) or failed (`build-failed`).
# Asked of GitHub only when there is one; an unreadable answer keeps the
# previous file. PREVIEW_RUNS_FILE replaces the API (tests).
builds() {
  local json
  if (($# == 0)); then
    echo '{}' >"$BUILDS"
    return 0
  fi
  if [[ -n ${PREVIEW_RUNS_FILE:-} ]]; then
    json=$(cat "$PREVIEW_RUNS_FILE")
  else
    json=$(github_get runs "/repos/$REPO/actions/workflows/$PREVIEW_WORKFLOW/runs?event=pull_request&per_page=50") ||
      { log "could not read the image builds"; return 0; }
  fi
  WAITING="$*" OUT=$BUILDS python3 -I -c '
import json, os, re, sys
try:
    runs = json.load(sys.stdin).get("workflow_runs") or []
except (ValueError, AttributeError):
    sys.exit(0)
out = {}
for item in os.environ["WAITING"].split():
    n, sha = item.split(":", 1)
    # The latest run of that commit (GitHub lists the newest first).
    run = next((r for r in runs if isinstance(r, dict) and r.get("head_sha") == sha), None)
    if not run:
        continue
    since = str(run.get("run_started_at") or run.get("created_at") or "")
    if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", since):
        since = ""
    if run.get("status") != "completed":
        out[n] = {"state": "building", "since": since}
    elif run.get("conclusion") == "failure":
        out[n] = {"state": "build-failed", "since": since}
tmp = os.environ["OUT"] + ".tmp"
with open(tmp, "w") as f:
    json.dump(out, f)
os.replace(tmp, os.environ["OUT"])
' <<<"$json"
}

sync() {
  local pulls line n sha version keep=() deploys=() waiting=() gone=() failed=0 dir
  # Left by a run that was stopped halfway: this run decides again.
  rm -f "$PREVIEWS_DIR"/pr-*/.deploying "$PREVIEWS_DIR"/pr-*/.removing

  if ! pulls=$(open_pulls); then
    log "could not read the open pull requests; nothing changed"
    return 1
  fi

  while read -r n sha; do
    [[ -n ${n:-} ]] || continue
    ((${#keep[@]} < MAX_PREVIEWS)) || break
    valid_number "$n" || continue
    version=pr-$n-${sha:0:7}
    if [[ $(running_version "$n") == "$version" || $(failed_version "$n") == "$version" ]]; then
      keep+=("$n")
    elif image_exists "$version"; then
      keep+=("$n")
      deploys+=("$n:$version")
    elif [[ -n $(running_version "$n") ]]; then
      # The new commit's images are still building: keep the running one.
      keep+=("$n")
      waiting+=("$n:$sha")
    else
      waiting+=("$n:$sha")
    fi
  done <<<"$pulls"
  builds "${waiting[@]}" || true

  # Remove first, so the memory is free before anything starts. The index
  # shows them as being removed meanwhile, and the deploys to come as starting.
  for dir in "$PREVIEWS_DIR"/pr-*; do
    [[ -d $dir ]] || continue
    n=${dir##*/pr-}
    valid_number "$n" || continue
    if [[ " ${keep[*]} " != *" $n "* ]]; then
      gone+=("$n")
      : >"$dir/.removing"
    fi
  done
  for line in "${deploys[@]}"; do
    mkdir -p "$PREVIEWS_DIR/pr-${line%%:*}"
    : >"$PREVIEWS_DIR/pr-${line%%:*}/.deploying"
  done
  write_index
  for n in "${gone[@]}"; do
    remove "$n" || failed=1
  done
  # A database volume whose directory is gone (a removal that failed halfway,
  # before #608) is removed too: no directory means nothing else sees it.
  for n in $(orphan_volumes); do
    if [[ " ${keep[*]} " != *" $n "* && ! -e $PREVIEWS_DIR/pr-$n ]]; then
      log "pr-$n: volume left without its preview"
      remove "$n" || failed=1
    fi
  done

  ((${#gone[@]} == 0)) || write_index
  for line in "${deploys[@]}"; do
    deploy "${line%%:*}" "${line#*:}" || failed=1
    rm -f "$PREVIEWS_DIR/pr-${line%%:*}/.deploying"
    write_index
  done
  # The index apply writes says this sync is over (#663): the timer starts
  # the next one SYNC_EVERY seconds after this run ends.
  # Then the images no preview runs any more: every push brought two (#34).
  prune_images
  CHECKED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  apply || failed=1
  panel || failed=1
  return "$failed"
}

[[ -d $PREVIEWS_DIR ]] || { echo "$PREVIEWS_DIR is missing" >&2; exit 1; }
exec 9>"$PREVIEWS_DIR/.lock"
flock -n 9 || { log "another run is in progress"; exit 0; }

case ${1:-} in
  sync) sync ;;
  apply) apply ;;
  remove) [[ $# -eq 2 ]] || usage; remove "$2" && prune_images && write_index ;;
  *) usage ;;
esac
