---
name: capi-ticket
description: How to write, split, start and close a Capi GitHub issue so the morning routine can pick it up. Use when creating an issue (audit, routine, follow-up, epic split), starting one in a thread, or closing it.
---

# Issues on Capi

Rules: [`docs/runbooks/morning-routine.md`](../../../docs/runbooks/morning-routine.md) (when a ticket is ready, labels, slots) and [`docs/runbooks/routines.md`](../../../docs/runbooks/routines.md#how-a-proposal-becomes-work) (proposals). This is the method. Issues are written in English; the owner reads the cards in French.

## 1. Write one

- One of `.github/ISSUE_TEMPLATE/` (`feature.md`, `bug.md`, `chore.md`), every heading filled: Context (why, linked issues), Scope (concrete files, routes, screens, tables), Acceptance criteria (checkable; tests for import, parsing, dedupe, categorization), Out of scope.
- A ticket that changes a screen names the three versions in Scope (Expo app, web on a phone, web on a computer), each with what changes or « nothing to change »: [`three-versions.md`](../../../docs/domain/three-versions.md).
- Labels: the template's type (`feat`, `fix`, `chore`) plus one `area:*`; `proposition` when it comes from an audit or a routine the owner has not said « Oui » to; `à-toi` for his own task. Never `prêt` or `en-cours` by hand.
- Milestone: the open one the work belongs to (`repos/GregoireBDN/capi/milestones?state=open`); none fits, say so.
- No real financial data: anonymised examples only.
- Server, Caddy, backups, Tailscale: an issue in the `infra` repo is the « Serveur » project's; here only a `pour-projet-serveur.md` handoff (the `capi-pr` skill › Server).

## 2. Dependencies, never in prose

- « After #n » in a body is not a dependency: add the « blocked by » link (`POST issues/<n>/dependencies/blocked_by` with `issue_id`, the blocker's numeric `id`, not its number). Epics and sub-issues are not dependencies.
- A ticket that adds a migration says so in Scope: only one migration runs at a time.
- Readiness is computed: with no open blocker and none of `epic`, `à-toi`, `proposition`, `pas-maintenant`, it gets `prêt`.

## 3. Split an epic

- The epic keeps the goal and a checklist of sub-issues; each sub-issue is one PR, one screen or one tool, testable alone.
- Blocked-by links only where a piece truly needs another merged first.

## 4. Start and close

- Start: replace `prêt` with `en-cours`, branch per the `capi-pr` skill, one project-memory note for the issue only if something will outlive the thread.
- Stopped without closing (split, abandoned, owner said stop): remove `en-cours`.
- Closed by its PR's `Closes #n`: remove `en-cours`, add `prêt` to each issue it was blocking whose last open blocker it was (`GET issues/<n>/dependencies/blocking`), and file follow-ups as new issues.
