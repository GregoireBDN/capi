#!/usr/bin/env bash
# What a friend's device reaches on the shared server (#550,
# docs/runbooks/friends-access.md). Run it from a device signed in to Tailscale
# with a TEST friend's account that accepted the server's share, never from the
# owner's account (the owner-only hosts would answer and the check fails, on
# purpose):
#
#   deploy/check-shared-access.sh [--open URL]... [--refused URL]... [--closed PORT]...
#
# --open URL     must answer 2xx or 3xx (the app friends are invited to)
# --refused URL  must answer 403 exactly (Caddy's owner-only rule); a 502 or a
#                200 means the host is reachable past Caddy
# --closed PORT  must not accept a TCP connection on the server's address
#                (the address the first --open host resolves to)
#
# With no argument, Capi's list below. Nothing here knows Capi outside that
# block, so the script can move to the infra repo as it is. Exit 0 only when
# every check passes. Needs bash (3.2 is enough: macOS), curl and nc.
set -euo pipefail

open=() refused=() closed=()
while (($#)); do
  case $1 in
    --open) open+=("$2"); shift 2 ;;
    --refused) refused+=("$2"); shift 2 ;;
    --closed) closed+=("$2"); shift 2 ;;
    -h | --help) sed -n '2,19p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

# --- Capi's defaults (the only app-specific block) -------------------------
if ((${#open[@]} + ${#refused[@]} + ${#closed[@]} == 0)); then
  domain=${BASE_DOMAIN:-gbodin.cloud}
  open=("https://capi.$domain/api/health")
  refused=(
    "https://capi-staging.$domain/"
    "https://$domain/"
    "https://capi-previews.$domain/"
    "https://capi-pr-1.$domain/"
  )
  closed=(22 80 3000 4000 5432)
fi
# ---------------------------------------------------------------------------

if ((${#open[@]} == 0)); then
  echo "at least one --open URL is needed (it names the server)" >&2
  exit 2
fi

failures=0
pass() { printf '  ok    %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; failures=$((failures + 1)); }

# status URL: the HTTP status, 000 when nothing answers. No body is kept.
status() {
  curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$1" 2>/dev/null || true
}

echo "Open to a friend:"
for url in "${open[@]}"; do
  code=$(status "$url")
  if [[ $code =~ ^[23][0-9][0-9]$ ]]; then pass "$url → $code"; else fail "$url → ${code:-000} (expected 2xx/3xx)"; fi
done

echo "Refused to a friend (403):"
for url in ${refused[@]+"${refused[@]}"}; do
  code=$(status "$url")
  case $code in
    403) pass "$url → 403" ;;
    000 | '') fail "$url → no answer (expected 403: a timeout says nothing about Caddy's rule)" ;;
    *) fail "$url → $code (expected 403)" ;;
  esac
done

if ((${#closed[@]})); then
  # The address curl itself connected to for the first open host.
  address=$(curl -sS -o /dev/null -w '%{remote_ip}' --max-time 10 "${open[0]}" 2>/dev/null || true)
  echo "Closed ports on ${address:-?}:"
  if [[ -z $address ]]; then
    fail "${open[0]} did not connect: no address to test"
  elif ! command -v nc >/dev/null; then
    fail "nc is missing: ports not tested"
  else
    for port in "${closed[@]}"; do
      if nc -z -w 5 "$address" "$port" >/dev/null 2>&1; then
        fail "tcp/$port accepts a connection"
      else
        pass "tcp/$port"
      fi
    done
  fi
fi

if ((failures)); then
  echo "$failures check(s) failed: do not share the server with a friend yet." >&2
  exit 1
fi
echo "Every check passed."
