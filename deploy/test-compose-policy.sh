#!/usr/bin/env bash
# Tests check-compose-policy.sh (#918): each refused setting on JSON fixtures
# (no Docker needed), then the repository's own compose files with the real
# `docker compose`, when there is one. Run by test-deploy.sh.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
check=$here/check-compose-policy.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

# A service that passes: what docker-compose.prod.yml's hardening gives.
base='{"name":"t","services":{"web":{"image":"x","cap_drop":["ALL"],"security_opt":["no-new-privileges:true"],
"volumes":[{"type":"volume","source":"data","target":"/data"},{"type":"tmpfs","target":"/tmp"}]}},
"volumes":{"data":{"name":"t_data"}},"networks":{"default":{"name":"t_default"},"proxy":{"name":"proxy","external":true}}}'

# with PYTHON-EXPRESSION — the base configuration changed by the expression
# (`c` is the configuration, `s` the web service).
with() {
  python3 -I -c 'import json,sys
c = json.loads(sys.argv[1]); s = c["services"]["web"]
exec(sys.argv[2])
print(json.dumps(c))' "$base" "$1"
}

# expect pass|refuse NAME PYTHON-EXPRESSION [--allow-bind PATH...]
expect() {
  local want=$1 name=$2 expr=$3 out rc=0
  shift 3
  with "$expr" >"$work/config.json"
  out=$("$check" "$@" --json "$work/config.json" 2>&1) || rc=$?
  if [[ $want == pass && $rc -eq 0 ]] || [[ $want == refuse && $rc -eq 1 && $out == *"refused"* ]]; then
    echo "ok   - $name"
  else
    echo "FAIL - $name (expected $want, exit $rc)"
    printf '%s\n' "$out" | sed 's/^/       /'
    failures=$((failures + 1))
  fi
}

expect pass 'hardened service' 'pass'
expect refuse 'privileged' 's["privileged"] = True'
expect refuse 'network_mode host' 's["network_mode"] = "host"'
expect refuse 'network_mode of another container' 's["network_mode"] = "container:capi-db-1"'
expect refuse 'pid host' 's["pid"] = "host"'
expect refuse 'ipc host' 's["ipc"] = "host"'
expect refuse 'uts host' 's["uts"] = "host"'
expect refuse 'userns_mode host' 's["userns_mode"] = "host"'
expect refuse 'cgroup host' 's["cgroup"] = "host"'
expect refuse 'volumes_from' 's["volumes_from"] = ["db"]'
expect refuse 'devices' 's["devices"] = [{"source": "/dev/sda", "target": "/dev/sda", "permissions": "rwm"}]'
expect refuse 'device_cgroup_rules' 's["device_cgroup_rules"] = ["a *:* rwm"]'
expect refuse 'cap_add outside db' 's["cap_add"] = ["CHOWN"]'
expect refuse 'cap_add SYS_ADMIN' 's["cap_add"] = ["SYS_ADMIN"]'
expect refuse 'db with a sixth capability' 'c["services"]["db"] = dict(s, cap_add=["CHOWN", "SYS_ADMIN"])'
expect pass 'db with its five capabilities' \
  'c["services"]["db"] = dict(s, cap_add=["CHOWN", "DAC_OVERRIDE", "FOWNER", "SETGID", "SETUID"])'
expect refuse 'no cap_drop ALL' 'del s["cap_drop"]'
expect refuse 'no no-new-privileges' 's["security_opt"] = []'
expect refuse 'no-new-privileges false' 's["security_opt"] = ["no-new-privileges:false"]'
expect refuse 'seccomp unconfined' 's["security_opt"].append("seccomp:unconfined")'
expect refuse 'apparmor unconfined' 's["security_opt"].append("apparmor=unconfined")'
expect refuse 'label disable' 's["security_opt"].append("label:disable")'
expect refuse 'bind mount of /' 's["volumes"].append({"type": "bind", "source": "/", "target": "/host"})'
expect refuse 'bind mount of the server .env' \
  's["volumes"].append({"type": "bind", "source": "/srv/capi/.env", "target": "/e", "read_only": True})'
expect refuse 'Docker socket' \
  's["volumes"].append({"type": "bind", "source": "/var/run/docker.sock", "target": "/var/run/docker.sock"})'
expect refuse 'Docker socket even when allowed' \
  's["volumes"].append({"type": "bind", "source": "/run/docker.sock", "target": "/s"})' --allow-bind /run/docker.sock
expect pass 'allowed bind' \
  's["volumes"].append({"type": "bind", "source": "/srv/p/panel/server.mjs", "target": "/app/server.mjs"})' \
  --allow-bind /srv/p/panel/server.mjs
expect refuse 'bind next to an allowed one' \
  's["volumes"].append({"type": "bind", "source": "/srv/p/github.env", "target": "/g"})' \
  --allow-bind /srv/p/panel/server.mjs
expect refuse 'bind escaping an allowed one' \
  's["volumes"].append({"type": "bind", "source": "/srv/p/public/../github.env", "target": "/g"})' \
  --allow-bind /srv/p/public
expect refuse 'npipe mount' 's["volumes"].append({"type": "npipe", "source": "x", "target": "/n"})'
expect refuse 'secret from a host file' \
  's["secrets"] = [{"source": "k"}]; c["secrets"] = {"k": {"file": "/srv/capi/.env"}}'
expect refuse 'config from a host file' \
  's["configs"] = ["k"]; c["configs"] = {"k": {"file": "/etc/shadow"}}'
expect refuse 'named volume binding a host path' \
  'c["volumes"]["data"] = {"name": "t_data", "driver_opts": {"type": "none", "o": "bind", "device": "/"}}'
expect refuse 'volume driver' 'c["volumes"]["data"] = {"name": "t_data", "driver": "local-persist"}'
expect refuse 'host network' 'c["networks"]["h"] = {"name": "host", "external": True}'
expect refuse 'every service is checked' 'c["services"]["other"] = dict(s, privileged=True)'

# Unreadable input is a usage error, not a pass.
rc=0
echo 'not json' | "$check" --json - >/dev/null 2>&1 || rc=$?
if [[ $rc -eq 2 ]]; then echo "ok   - not JSON"; else echo "FAIL - not JSON (exit $rc)"; failures=$((failures + 1)); fi

# The repository's compose files pass, with every profile on.
if docker compose version >/dev/null 2>&1 && ! docker compose version 2>&1 | grep -q fake; then
  mkdir -p "$work/srv"
  cp "$root"/docker-compose.prod.yml "$root"/docker-compose.staging.yml "$root"/docker-compose.preview.yml "$work/srv/"
  cat >"$work/srv/.env" <<'EOF'
CAPI_VERSION=sha-0000000
POSTGRES_USER=capi
POSTGRES_PASSWORD=placeholder
APP_DB_PASSWORD=placeholder
JWT_SECRET=placeholder
APP_URL=https://capi.example.test
DB_VOLUME=capi_db_data
PREVIEW_NUMBER=1
EOF
  real() {
    local name=$1 dir=$2 out rc=0
    shift 2
    out=$(cd "$dir" && "$check" "$@" 2>&1) || rc=$?
    if [[ $rc -eq 0 ]]; then echo "ok   - $name"; else
      echo "FAIL - $name (exit $rc)"
      printf '%s\n' "$out" | sed 's/^/       /'
      failures=$((failures + 1))
    fi
  }
  real 'docker-compose.prod.yml' "$work/srv" -- -f docker-compose.prod.yml
  real 'with the staging override' "$work/srv" -- -f docker-compose.prod.yml -f docker-compose.staging.yml
  real 'with the preview override' "$work/srv" -- -f docker-compose.prod.yml -f docker-compose.preview.yml
else
  echo "skip - the repository's compose files (no docker compose)"
fi

# The demo sign-in reaches the running API: under `migrate` it did nothing (the
# previews panel's switch changed no page). Its service is the last two-space
# key above it.
service=$(awk '/^  [a-z][a-z0-9_-]*:$/ { s = $1 } $1 == "DEMO_AUTO_SIGN_IN:" { sub(":", "", s); print s }' "$root/docker-compose.preview.yml")
if [[ $service == api ]]; then echo "ok   - DEMO_AUTO_SIGN_IN is set on the api service only"; else
  echo "FAIL - DEMO_AUTO_SIGN_IN is set on: ${service:-nothing}"
  failures=$((failures + 1))
fi

if ((failures)); then
  echo "$failures compose policy test(s) failed"
  exit 1
fi
echo "compose policy tests passed"
