# Public edge (#568, ADR 0010)

## In short

- One public site, `capi.<domain>`, on its **own Caddy listener** (public IPv4, port 443), so no tailnet site block answers from the internet whatever the `Host` header. The remote MCP host keeps its listener (8443, Anthropic's range). Everything else (staging, previews and their panel, the portal, other apps, `admin.capi.<domain>`, SSH) stays on the tailnet.
- Caddy sets `X-Capi-Edge: public` on the public site and `X-Capi-Edge: tailnet` on every tailnet site, **overwriting** the client's; the API refuses the admin on `public` ([edges](../domain/auth-and-sessions.md#public-and-tailnet-edges-568)). Caddy also answers 404 on `/settings/users*` and `/api/admin*` on the public site: two locks.
- The admin signs in at `admin.capi.<domain>` (tailnet, owner's devices only): `ADMIN_APP_URL` in the production `.env`, and Caddy sends it to the [admin site](production-stack.md#admin-site-1682), `capi-admin:3000`, which itself answers 404 to `X-Capi-Edge: public`. Once every site sets the header, `EDGE_HEADER_REQUIRED=true`: the API and the admin site both read it (#1749), and then serve the admin only to `X-Capi-Edge: tailnet`.
- Edge limits, TLS and logs below. The Caddyfile, the firewall and DNS live in the infra repo; this page says what Capi needs from them.

## What Capi needs from Caddy

| Setting     | Value                                                                                                                          | Why                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Listener    | public site bound to the public IPv4 only, port 443; no IPv6 until the outside scan covers it; port 80 closed                  | ADR 0010 §1                                                                                       |
| Edge header | `header_up X-Capi-Edge public` (public site, MCP host), `header_up X-Capi-Edge tailnet` (every tailnet site that reaches Capi) | the API's admin lock; `header_up` replaces the client's value                                     |
| Admin paths | public site: `/settings/users`, `/settings/users/*`, `/api/admin`, `/api/admin/*` → 404                                        | the edge lock                                                                                     |
| Client IP   | the TCP peer: no `trusted_proxies` on the public listener (no CDN in front)                                                    | the web's `TRUSTED_PROXIES` (`caddy`) and the API's stay as they are: Caddy is still the only hop |
| Rate limit  | per IP: about 300 requests / min on the site, 20 / min on `/api/auth/*` (`caddy-ratelimit`), 429 with `Retry-After`            | T32; the API's own per-IP and per-address limits stay behind it                                   |
| Body size   | `request_body max_size 6MB`                                                                                                    | the largest body is an import file (5 MB, `PROXY_BODY_MAX_BYTES`)                                 |
| Timeouts    | `read_header 10s`, `read_body 30s`, `write 60s`, `idle 2m`, `max_header_size 16KB`                                             | slow clients                                                                                      |
| Protocols   | `h1 h2` (no HTTP/3, so UDP 443 stays closed)                                                                                   | fewer open surfaces                                                                               |
| TLS         | Caddy's defaults (TLS 1.2+, modern ciphers, OCSP stapling); issuer **Let's Encrypt only**                                      | the `CAA` record below; Caddy's default ZeroSSL fallback would be refused                         |
| HSTS        | `max-age=31536000; includeSubDomains`, **no preload**                                                                          | ADR 0010 §5                                                                                       |
| Logs        | no query string, no `Cookie`, `Authorization` or `Referer`; 90 days at most (#760)                                             | privacy rules                                                                                     |

DNS: `CAA 0 issue "letsencrypt.org"` and `CAA 0 issuewild "letsencrypt.org"` on the domain. The DNS switch itself is #579.

## Acceptance (from a machine outside the tailnet)

```bash
IP=<public IPv4>
nmap -Pn -p- "$IP"                       # 443 open; 8443 filtered (Anthropic only); nothing else
nmap -Pn -6 -p- "<public IPv6>"          # nothing open
curl -sS --resolve capi.<domain>:443:$IP https://capi.<domain>/api/health            # 200
curl -sS -o /dev/null -w '%{http_code}\n' --resolve capi.<domain>:443:$IP \
  -H 'X-Capi-Edge: tailnet' https://capi.<domain>/api/admin/users                   # 404
curl -sS -o /dev/null -w '%{http_code}\n' --resolve capi.<domain>:443:$IP \
  https://capi.<domain>/settings/users                                              # 404
for h in capi-staging apercus admin.capi <portal>; do                         # each refused (TLS alert or no answer)
  curl -sS -m 5 --resolve $h.<domain>:443:$IP https://$h.<domain>/ ; done
testssl.sh --ip "$IP" https://capi.<domain>                                          # grade A or better
```

And the admin: a password or passkey sign-in at `https://capi.<domain>` answers « Ce compte s’ouvre dans Capi Admin »; at `https://admin.capi.<domain>` from the owner's devices it works.

## Each user's texts under their key (#1752)

ADR 0011 level B (labels, notes and names under each user's own key, [data key](../domain/data-key.md#labels-notes-and-names-under-the-key-b2-746)) is built, on by default on staging and the previews, and **off in production until the server's `.env` says otherwise**. The owner chose on 2026-12-30 (written in #579): on before the first invited tester.

To turn it on, in the server's `.env`, then a deploy (or `docker compose up -d api`):

```bash
USER_TEXT_ENCRYPTION=true
```

What it changes:

- Each account's texts move under its key at its next request that carries the key, from a session or a token (the owner's own account included): nothing to do by hand.
- A personal access token or a remote MCP connection made before v0.8.0 (2026-12-11, #748) has no copy of the key: it reads « Verrouillé » until it is made again (Réglages › Assistants). One made since keeps working.
- A forgotten password **without the recovery key** makes a new key: the old texts read « Illisible ». Check « Code anti-oubli » is saved before turning it on.
- Turning it off again does not bring the texts back in clear: a moved account stays under its key.

To check, as the database owner (counts only, never a label):

```sql
SELECT count(*) FILTER (WHERE raw_label LIKE 'ut:v1:%'), count(*) FROM transactions
  WHERE user_id IN (SELECT user_id FROM user_keys);
SELECT count(*) FILTER (WHERE text_encrypted_at IS NOT NULL), count(*) FROM user_keys;
```

After the owner's next sign-in the two numbers of the first line are equal and his line of `user_keys` is dated; an account that has not come back since keeps its old rows until it does. The example account ([« Voir un exemple »](../domain/example.md)) has no key: its made-up labels stay in clear, so the first line leaves it out.
