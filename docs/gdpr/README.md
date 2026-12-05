# GDPR

What Capi does to comply with the GDPR once it is a public service (#571, milestone M17, epic #554). The friends version only needed the testers' notice (#552); a service reachable from the internet that holds bank data needs the whole set below. The owner, as a private person running a free, invitation-only service, is the **controller**: the household exemption (Art. 2(2)(c)) stops applying once people outside his household use it.

## In short

- **Who**: one controller (the owner), no DPO (not required: no public body, no large-scale monitoring or special categories as a core activity). Contact address and identity: the `CONTROLLER` constant in `apps/web/src/components/legal/controller.ts`, shown on the two public pages.
- **What the users read**: two public French pages, reachable before sign-up and linked from the sign-in and sign-up screens and from Réglages › Vos données ici: `/confidentialite` (privacy policy) and `/conditions` (terms of use and legal notice). Their text lives in `apps/web/src/components/legal/` and must stay true: change it in the same PR as the behaviour it describes, and bump `LEGAL_UPDATED_ON`. A change to the terms also bumps `TERMS_VERSION` (`apps/api/src/legal/terms-version.ts`): every account records the version it accepted and when (`users.terms_version`, `terms_accepted_at`, #761), and anyone on an older one is shown « Conditions mises à jour » once, until « J'accepte ».
- **Register** of processing activities (Art. 30): [`register.md`](register.md), one entry per purpose with its legal basis, data, people, recipients and retention.
- **Processors** and transfers (Art. 28, 44–49): [`processors.md`](processors.md).
- **Impact assessment** (Art. 35): [`dpia.md`](dpia.md). Not strictly required at Capi's scale (one criterion of nine), done anyway because the data is financial.
- **Breach procedure** (Art. 33–34, CNIL within 72 h): [`breach.md`](breach.md), the step after the incident runbook (#570).
- **Users' rights** (Art. 15–22) and how each one is met in the app, checked end to end: [`rights.md`](rights.md), with the gaps found and their issues.

## Keeping it true

- A new table, column or outside service that holds or receives personal data updates [`register.md`](register.md) (and [`processors.md`](processors.md) for a service) in the same PR, and the policy if a user would want to know.
- A change of retention (backups #551, logs, invitations) updates the register, the policy and `BACKUP_RETENTION_MONTHS` together.
- When ADR 0011 option B lands (epic #744), the policy's « Qui peut lire vos données » section changes: free text becomes unreadable by the operator.
- These documents are the owner's to review: a PR that changes them carries the `à-valider` label.
