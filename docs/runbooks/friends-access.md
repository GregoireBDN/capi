# Friends' access to the server (#550)

## In short

A friend (#538, [ADR 0009](../adr/0009-several-users.md)) reaches Capi through **Tailscale node sharing**: the owner shares the VPS with the friend's own Tailscale account, nothing is published on the internet. A shared node answers on every port the policy allows and every name Caddy serves, so two locks, both in the `infra` repo, keep a friend to **production only**:

| Lock                        | Where                 | What it does                                                                                    |
| --------------------------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| 1. Tailscale grant          | Tailscale policy file | `autogroup:shared` reaches the server on `tcp:443` only: no SSH, no 80, no other port.          |
| 2. Caddy owner-only snippet | `infra` Caddyfile     | Every site except `capi.<domain>` answers **403** to any device that is not one of the owner's. |

| Host                                    | Owner's devices                                                  | A friend's device |
| --------------------------------------- | ---------------------------------------------------------------- | ----------------- |
| `capi.<domain>` (production)            | yes                                                              | yes               |
| `capi-staging.<domain>`                 | yes                                                              | 403               |
| `capi-pr-<n>.<domain>` (previews)       | yes                                                              | 403               |
| `capi-previews.<domain>` (panel)        | yes                                                              | 403               |
| `<domain>` (portal) and every other app | yes                                                              | 403               |
| SSH, any other port                     | per the policy                                                   | closed            |
| `capi-mcp.<domain>` (public MCP host)   | Anthropic's ranges only, unchanged ([remote MCP](remote-mcp.md)) | same              |

**Never share the server before both locks are in place and `deploy/check-shared-access.sh` passes from a test account** (the #553 audit's rule, [report § 9](../security/audit-2026-11-14.md#9-multi-user-audit-2026-12-04-before-the-first-invitation-553)): a preview signs anyone in to the demo account, and staging, the panel and the portal are built for the owner alone.

## Why these two locks

- **Today's policy denies a shared user everything**: it grants `autogroup:admin` → `tag:server` on 22/80/443 and nothing else ([threat model](../security/threat-model.md) B1), and Tailscale's policy is deny by default. Lock 1 opens 443 and nothing more.
- **443 alone is not enough**: every host lives behind the same Caddy on the same address, chosen by the TLS name. Only Caddy can tell `capi` from `capi-staging`, so only Caddy can refuse.
- **Caddy refuses by allow-list, not by deny-list**: the owner-only sites accept only the owner's devices' tailnet addresses (IPv4 `100.x` and IPv6 `fd7a:115c:a1e0::…`, both, since Caddy sees both, [production stack](production-stack.md#client-ips-and-trusted-proxies)). A friend's new device, or a new friend, is refused without any change; a new device of the owner's is refused too until added (fail closed, a 403 is the reminder). A deny-list of friends would open everything to the friend's next device.
- **Owner-only is the default for every site**: the snippet is imported by every site block but production's, so an app added later is closed to friends unless its block says otherwise.
- Alternative kept for later: an identity check (`tailscale whois` login equals the owner's, like the previews panel's merge, [previews](previews.md#merge-or-ask-a-fix-from-the-panel-630)) through Caddy's `forward_auth`, which needs no address list but adds a service with access to `tailscaled`. Worth it if the list of devices changes often.

A sketch for the infra repo (the infra runbook decides the exact form):

```caddyfile
# owner-devices.caddy: one line per device, IPv4 and IPv6
(owner_only) {
	@not_owner not remote_ip 100.x.y.z fd7a:115c:a1e0::aaaa 100.x.y.w fd7a:115c:a1e0::bbbb
	respond @not_owner 403
}

capi-staging.gbodin.cloud {
	import owner_only
	reverse_proxy capi-staging-web:3000
}
```

```jsonc
// Tailscale policy file, grants
{ "src": ["autogroup:shared"], "dst": ["tag:server"], "ip": ["tcp:443"] }
```

## Add a friend

In this order: each step only opens what the previous ones already guard.

1. **Caddy** (infra, once): the owner-only snippet on every site but production's, reloaded. Check from the owner's phone and Mac that staging, the panel and the portal still open.
2. **Tailscale policy** (once): the grant above. Save; the admin console checks the syntax.
3. **Test account** (once, and after any change to Caddy or the policy): a second Tailscale account of the owner's (another email), on the Mac through Tailscale's account switcher. Share the server with it, accept, then from the Mac on that account: `deploy/check-shared-access.sh`. Every line `ok`; then back to the owner's account.
4. **Share** the server with the friend: admin console › Machines › the server › Share… › their email. They accept from the link ([guide-ami](../guides/guide-ami.md) step 1).
5. **Invite** them in Capi: Réglages › Utilisateurs › Inviter (#546, #560). The invitation link only works once the share is accepted.

The server's address in the friend's tailnet is « typically » the one it has in the owner's (Tailscale's sharing page). If it isn't, `capi.<domain>` (a DNS record to that address) doesn't reach it from their device: the check of step 3 shows it on a test account first.

## Remove a friend

1. **Revoke the share**: admin console › Machines › the server › Share… › revoke. Their devices lose the server at once: nothing else to change in Caddy or the policy.
2. **In Capi**: Réglages › Utilisateurs › their row › Supprimer (or Suspendre to keep their data for now, #547, #560).

## Checks

`deploy/check-shared-access.sh` (no argument: Capi's hosts under `BASE_DOMAIN`, default `gbodin.cloud`) expects production's health route to answer, staging, the portal, the panel and a preview to answer **403** (a 502 or a timeout is a failure: it says nothing about the rule), and ports 22, 80, 3000, 4000 and 5432 to be closed. Other lists: `--open URL`, `--refused URL`, `--closed PORT`. It runs with macOS's own bash, curl and nc, and exits 1 on any failure. It knows Capi only in one marked block, so it can move to the infra repo.
