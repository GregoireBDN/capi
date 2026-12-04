# Personal data breach procedure (Art. 33–34)

What the owner does once an incident (the monitoring and incident runbook of #570) touches users' personal data: read, copied, changed, deleted or made unavailable, by accident or on purpose. The incident runbook contains and fixes; this page decides who must be told, and when.

## 1. Start the clock (hour 0)

The 72 hours start when the owner is **reasonably certain** that personal data was affected, not when the investigation ends. Write down at once, in a private note (never in a public issue or a PR):

- when it was noticed, by whom, how;
- what data (which tables or kinds), which users (count, ids), which period;
- the likely cause and whether it is still going on.

## 2. Contain

Follow the incident runbook (#570): revoke sessions and tokens (`refresh_tokens`, access tokens, OAuth grants), rotate secrets (`JWT_SECRET`, database roles, the encryption key of #569), close the public edge and fall back to the tailnet if needed (ADR 0010), restore from backup if data was destroyed.

## 3. Assess the risk to the people

| Level                     | Examples                                                                                | Notify the CNIL            | Tell the users                         |
| ------------------------- | --------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------- |
| **Unlikely to be a risk** | Encrypted backup lost with its key safe; a log line with an IP only                     | No, but record it (step 5) | No                                     |
| **Risk**                  | One user's data shown to another; a database copy with free text encrypted (ADR 0011 B) | **Yes, within 72 h**       | If it helps them protect themselves    |
| **High risk**             | Clear-text transactions, labels or balances read by an outsider; account takeovers      | **Yes, within 72 h**       | **Yes, without undue delay** (Art. 34) |

## 4. Notify

- **CNIL**: online at [notifications.cnil.fr](https://notifications.cnil.fr/notifications/index) within 72 h of hour 0. If some facts are missing, notify on time and complete later (Art. 33(4)). Say why if late.
- **Users** (high risk): an email to each affected user through `EmailService.sendMail`, in plain French: what happened, what data, what Capi did, what they should do (change password, revoke sessions, watch for phishing using their bank details), and the contact address. No amounts or labels in the email.
- **Processors**: if the breach is at a processor (Hostinger, backup storage, Resend), its DPA obliges it to warn the owner without undue delay; the owner then runs this procedure.

## 5. Record every breach

Every breach, notified or not, goes into the breach log (Art. 33(5)): a private file kept by the owner outside the repo (password manager or the infra repo's private notes), with facts, effects, decisions and why. Keep it at least 5 years.

## 6. Afterwards

A `fix` issue for the cause (`SECURITY.md`), an update of the threat model (`docs/security/threat-model.md`) and of the DPIA ([`dpia.md`](dpia.md)) if a risk was misjudged.
