---
name: capi-securite
description: How to fix a security finding on Capi (pentest, fuzzing, audit issue) and prove it, by re-running its check on the production-like stack, also from a cloud session. Use when a ticket comes from docs/security/ or a pentest, or a change touches auth, sessions, limits, CSP, logging of private data or the MCP adapter.
---

# Fixing a security finding on Capi

Rules: [`SECURITY.md`](../../../SECURITY.md#in-short), [`CLAUDE.md`](../../../CLAUDE.md) › Privacy, the [threat model](../../../docs/security/threat-model.md) and the [ASVS checklist](../../../docs/security/asvs-l2-checklist.md). The checks and how to run each: [`docs/security/pentest/README.md`](../../../docs/security/pentest/README.md). This is the method.

## 1. Reproduce first

- Find the finding in the report [`docs/security/audit-2026-11-14.md`](../../../docs/security/audit-2026-11-14.md) (its § and id; from F28 on, the final audit [`audit-2026-12-30.md`](../../../docs/security/audit-2026-12-30.md)) and the `stack.sh` section that found it (`api`, `signin`, `mcp`, `web`, `fuzz`, `edge`…).
- `docs/security/pentest/stack.sh up`, then that section on `main`: note the failing lines (counts only). The fix is done when the same section, on the branch, no longer reports them.
- A spec that breaks the rule and expects the refusal goes with the fix, like a database rule (the `capi-migration` skill when it is one).

## 2. Fix

- The smallest change that closes it at the right layer: a guard, a limit, a constraint, a header. Never a check in the web app alone when the API can be called directly.
- Count a refused attempt with `recordSecuritySignal(kind)` (the kind only) when an owner should be alerted ([`SECURITY.md`](../../../SECURITY.md), [incident runbook](../../../docs/runbooks/incident.md)).
- Logs, errors and alerts carry no label, amount, email, token or address, even in a refusal message.
- A limit or a lockout says its numbers in the feature's `docs/domain/` file, and the report's line for the finding says « fixed in #<pr> ».

## 3. Run the stack in a cloud session

`stack.sh` needs Docker. In a cloud session:

- `sudo dockerd &` (with the session's `HTTPS_PROXY` in its environment if pulls fail).
- An override file **outside the repository**, passed as `AUDIT_BUILD_OVERRIDE`: builds with `network: host` and the proxy as build args; the session's CA bundle (`~/.ccr/ca-bundle.crt`) through `additional_contexts` and `NODE_EXTRA_CA_CERTS` in copies of the Dockerfiles, without `apk upgrade`; the database as plain `postgres:17-alpine` with `build: !reset null` and a `command` without the pgaudit preload (its image can't be fetched from here).
- `stack.sh down` removes the images (a rebuild takes about 5 minutes); `stack.sh` itself is tracked, never delete it while cleaning up.
- Without Docker, API specs run on the local cluster: `sudo pg_ctlcluster 16 main start`.

## 4. The pull request

- With the `capi-pr` skill. Auth, sessions, workflows, compose: labelled `à-valider`, waits for the owner.
- « How tested »: the section run, before and after, in counts. Never paste a token, a password or a response body with data.
- CI: gitleaks flags password-like literals in scripts (build them at run time); Semgrep flags `fetch` to `http://` in pentest scripts (`nosemgrep` on the line before, with the reason).
- A finding that needs the server or Caddy is not fixed here: see the `capi-pr` skill › Server.
