# ADR 0010 — Capi on the public internet: one public host, admin kept on the tailnet, invitation only

- **Status**: Proposed
- **Date**: 2026-12-04
- **Issue**: #564 (milestone M17 « Passage en public », epic #554); unblocks #565–#571, then the pentest #572–#578 and the go-live #579. Decides the open points of #567 (breached passwords), #568 (edge, HSTS) and #596 (operator access).

## Context

Since ADR 0001 Capi is reachable through the owner's tailnet only, and friends reach production through Tailscale node sharing with two locks that keep them off everything else (#550, [friends' access](../runbooks/friends-access.md)). The one public listener is the remote MCP host (`capi-mcp.<domain>`, port 8443), limited to Anthropic's address range (ADR 0003).

The owner's goal (2026-11-27, #554) is to take Capi public once the friends' version works: a person invited by the admin signs in from any phone, without installing Tailscale. Sign-up stays by invitation at first (#546).

The [threat model](../security/threat-model.md) rests on the tailnet: actor A1 (internet attacker) reaches nothing, and several findings of the #102 audit were rated low for that reason (per-IP throttling only, no second factor, no lockout, no alerting). Going public brings A1 in, and with it credential stuffing, bots on the auth pages and scans of every host name the server answers.

Facts that shape the choice:

- Capi holds bank data: confidentiality comes first, availability is low value (read a few times a month, nothing depends on it in real time).
- One person maintains the server in spare time (ADR 0001): few moving parts.
- The admin account holds no data and only manages users (#704); staging, the previews and their panel, the portal and other apps share the server and must stay private.
- Passkeys are bound to the host name (`WEBAUTHN_RP_ID`, from `APP_URL`), the PWA is installed from `capi.<domain>`, and cookies are `__Host-` (host-bound). Keeping the same name keeps every passkey, install and session.

## Decision

### 1. One public host: the app; everything else stays on the tailnet

| Name / surface                                          | After go-live                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `capi.<domain>` (web app, `/api/*` through its proxy)   | **Public**: DNS record to the VPS's public IPv4, served by Caddy on a public listener |
| `capi-mcp.<domain>` (remote MCP adapter)                | Public as today, Anthropic's range only (ADR 0003)                                    |
| `admin.capi.<domain>` (new, the admin account's way in) | Tailnet only, owner's devices only (the #550 allow-list)                              |
| Staging, previews and their panel, portal, other apps   | Tailnet only, owner's devices only                                                    |
| Swagger / OpenAPI                                       | Off in production already (#180)                                                      |
| SSH, deploy path, Postgres, the API container           | Never published (unchanged)                                                           |

- **Same name, new address.** `capi.<domain>` moves from the tailnet IP to the public IP (DNS only in Cloudflare, grey cloud). Passkeys, the installed PWA and cookies keep working; the owner uses the public host too.
- **A separate listener**, like the MCP one: the public site block lives on its own Caddy listener, so no tailnet site block can be reached from the internet by a `Host` header. IPv4 only at go-live (the public IPv6 is not listened on, as for the MCP host); IPv6 is added once #568's outside scan covers it.
- **The admin works on the tailnet only.** The public site answers 404 on the admin routes (`/api/admin/*` and the admin pages), and Caddy sets a header naming the edge (`public` or `tailnet`) on every request, overwriting what the client sent; the API refuses to sign in, or to serve, an admin account on the `public` edge. Two locks again: the edge path filter, and the API's role check. The admin signs in at `admin.capi.<domain>` (same containers, its own host, its own passkeys and cookies).
- **Rollback in one command** (#570, #579): DNS back to the tailnet IP and the public listener down; rehearsed and timed before go-live.

**Rejected: a proxy or WAF in front (Cloudflare proxied, Bunny, any CDN).** To filter or cache, it terminates TLS: it would read every page and API response in clear, that is every user's bank labels, amounts and balances, and hold their session cookies. That is a third party inside the most sensitive data flow, against the privacy rules of the project and the promise of the notice (#552). What it would add (DDoS absorption, bot scoring) matters little for a low-availability, invitation-only app; the edge limits of #568 and the proof of work of #567 cover bots. Stated plainly: with no proxy, a large DDoS takes Capi offline, and the answer is to wait or roll back to the tailnet, not to let a CDN read the data.

**Rejected: Tailscale Funnel.** As in ADR 0003: Tailscale's relays in the path, the `ts.net` name instead of ours (new passkeys and PWA installs), less control over limits than Caddy.

**Rejected: stay on the tailnet and share the node with each person.** It works for a few friends (#550) and stays the fallback, but every person must install Tailscale and accept a share, which is the step the public version removes.

**Rejected: client certificates (mTLS) on the public host.** Strong, but installing a certificate on an iPhone for a PWA is a step most invited people would not get through.

### 2. Sign-up: invitation only, with a ceiling

- **Invitation only**, from the admin (#546), as today. No public sign-up form, no waiting list.
- **A ceiling on accounts**: an instance setting (default 20), refused by the database beyond it, so a bug in the invitation path cannot open the instance.
- **Per-account limits**, so one account can't exhaust the server: import size (already capped), personal access tokens and OAuth connections per user, and the per-user request budget of the API.

**Rejected for now: a waiting list.** A public form collects emails of people who are not users (a new processing under GDPR) and attracts spam, for no gain while the admin invites by hand.

**Rejected for now: open sign-up.** It turns a service for people the owner knows into one for strangers: abuse, support, legal duties of a public service at scale, and the operator-access question of §4 changes weight. It needs its own ADR, after a period of public use on invitation.

### 3. Authentication on a public host

- **A second factor for every account** (#566): a passkey, or a password with a TOTP app; recovery codes. No SMS, ever.
- **Lockout per account** with a growing delay (#565), on top of the per-IP throttle; same answers and timing for unknown, locked and wrong.
- **Bots**: a self-hosted proof of work on the auth pages (#567), no third-party CAPTCHA.
- **Breached passwords: an offline list** shipped with the API image (the most common breached passwords, refreshed with the image), checked at sign-up and password change. **Rejected: Have I Been Pwned's range API.** Only a 5-character hash prefix leaves, which is private enough, but it is an outbound call during sign-up to a third party, against the project's « nothing leaves but asset ids » rule; with a mandatory second factor, a long-tail breached password is a small residual.
- **Email verification before any data**, SMTP mandatory in production (#567; Resend since 2026-12-04).

### 4. Data at rest and the operator

- **Level 1 at go-live** (the owner's choice for the friends' version, 2026-11-27, #569): application-level encryption with a server-side key for wallet public keys and addresses, TOTP secrets, contact match labels and free-text notes; transactions stay in clear (search, rules, statistics need them); backups encrypted with a key not stored next to them.
- **Operator access (#596)**: level 1 is kept for the public version too, because sign-up stays by invitation: every user knows who runs the server, and the notice says the administrator could technically read their data (#552, #571). **Per-user keys or end-to-end encryption are reconsidered by the ADR that would open sign-up** (§2), where users would no longer know the operator.
- An audit trail of the operator's own database access is not added: root on the VPS can bypass any such log.

### 5. Edge settings (#568)

- TLS 1.2+ with modern ciphers (Caddy's defaults), OCSP stapling, a `CAA` record naming Let's Encrypt only.
- **HSTS** one year with `includeSubDomains`, **no preload**: preload is hard to undo for the whole domain and adds nothing for a PWA opened from its icon.
- Edge rate limits per IP, body size caps, slow-client timeouts; fail2ban on repeated 401 / 429 is optional.
- `TRUSTED_PROXIES` re-checked for the public path; Caddy's public logs keep no query string and no `Referer`, as on the tailnet.

### 6. Security target

**OWASP ASVS 4.0.3 level 2 complete** (the existing [checklist](../security/asvs-l2-checklist.md), every row Pass, Accepted with a reason, or N/A), plus **level 3 for authentication (V2), sessions (V3) and stored cryptography (V6)** where the items apply.

**Rejected for this pass: moving to ASVS 5.0** (May 2025). Its requirements are renumbered and regrouped; re-mapping the whole checklist is a pass of its own, worth doing at the next full audit after go-live, not between the hardening and the pentest.

### 7. Conditions for go-live (#554 order)

1. This ADR accepted; the threat model and CLAUDE.md say what changes (this PR).
2. Hardening merged and deployed: #565 lockout, #566 second factor, #567 bots / email / breached passwords, #568 public edge and admin on the tailnet, #569 encryption at rest and rotation, #570 monitoring, alerts and incident runbook (drill done), #571 GDPR documents.
3. Audit and pentest by area, every finding fixed or accepted with a `fix` issue: #572 auth, #573 API, #574 front, #575 MCP / OAuth / prompt injection, #576 infra / CI, #577 fuzz and load.
4. #578 final report and the owner's **go**.
5. #579: rollback rehearsed, then the DNS switch, an outside scan showing only `capi.<domain>` (and the MCP host from Anthropic's range), a first week of daily watch.

## Consequences

- The threat model brings A1 in scope for the public host and gains the threats of a public auth surface and of bank labels reaching Claude (T27–T32, planned); the « Tailnet only » assumption is replaced by this ADR's split.
- The infra repo (Serveur project) gets a second public listener and the `admin.capi` host; the #550 allow-list stays on every tailnet site. Capi gets an edge header read by the API and the admin-on-public refusal, both with specs.
- The admin signs in on a host of its own, a subdomain of the app's (`admin.capi.<domain>`), so the RP id `capi.<domain>` stays valid for its passkeys and nobody's passkey is re-registered; the API accepts both origins (#568). The wildcard certificate does not cover a second level: Caddy gets one for that name by DNS-01, like the others.
- No new third party sees user data: no CDN, no CAPTCHA, no breached-password API. DDoS resilience is accepted as low.
- Open sign-up and stronger operator protection come back together, in a later ADR.
