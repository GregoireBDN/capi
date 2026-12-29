# Runbook — the project's routines

Scheduled tasks of the Claude project that keep Capi moving without the owner writing a message (2026-11-28, after #601). Each one wakes the project's coordinator, which starts **one thread** for the run (the work stays out of the project chat) and posts at most one short message. The owner's only job is to answer decision cards: **yes or no to a task**, a visual direction, a merge. He keeps proposing ideas himself whenever he wants: an issue he files is ready as soon as it waits for no other ([morning routine](morning-routine.md#when-a-ticket-is-ready)).

## The week

The owner's week starts on **Friday**, when his weekly usage limit resets, and **Monday and Tuesday are rest days**: no routine runs, so a limit nearly spent by then is not used up by automation. Audits run early in the week, while the limit is full; the review closes it on Thursday. Round hours only.

| When (Europe/Paris)    | Routine                                        | Produces                                                                                         |
| ---------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Wed–Sun 6:00           | Morning: GitHub up to date, then ready tickets | backlog fixed, free slots filled, up to 6 tickets ([morning routine](morning-routine.md))        |
| Wed–Sun 12:00, 18:00   | Refills (same scheduled task)                  | `prêt` recomputed, free slots filled                                                             |
| Wed–Sun, on each close | Refill by the coordinator                      | the next ready ticket starts as soon as one closes                                               |
| Fri 20:00              | Security audit                                 | up to 2 proposals, one card each                                                                 |
| Sat 20:00              | Maintainability audit (for an AI)              | up to 2 refactor proposals, one card each                                                        |
| Sun 20:00              | Product proposals                              | 2 evolution ideas (3 if the audits left room), one card each                                     |
| Thu 20:00              | Weekly review and artifacts                    | the week in one message, artifacts updated, stale ones proposed for deletion, a release proposed |
| 1st of the month 9:00  | Month-end reminder                             | one message: import the statements, then « Bilan du mois »                                       |

Evening runs land after the day's work and before the next morning run, so a « Oui » given in the evening starts the next morning (Sunday evening's starts on Wednesday).

## Every run leaves its recap on « Routines Capi »

The owner reads his routines on a page, not in conversations. Every run, whatever the routine, ends by writing **one document** to the database of the « Routines Capi » artifact (https://claude.ai/artifact/Q11jKVYRX3E4bPekevPLzz), with the `ArtifactData` tool: `set` in the collection `runs`, `doc_id` `<routine>-<YYYY-MM-DD>` (rewriting the same day's document if it runs again, pinned with `if_version`):

```json
{
  "routine": "matin | securite | maintenabilite | propositions | revue | bilan",
  "at": "2026-11-29T06:00:00+01:00",
  "summary": "one or two short French sentences",
  "items": [
    {
      "label": "few words",
      "url": "https://…",
      "status": "attente | alerte | demarre | fusionne | info"
    }
  ]
}
```

`attente` items (a decision card, a preview to test, a PR to read), together with the « what to test » steps of every open visual PR (collection `tests`, [morning routine](morning-routine.md#decision-rules)), and `alerte` items (a live risk) appear at the top of the page under « T'attend »; the page shows each routine's latest run. At most 5 items, links to GitHub, threads or artifacts only, French, no amounts, labels or other financial data. A message in the project chat stays short and points to the page.

## How a proposal becomes work

```text
audit thread ── finds something ──> GitHub issue (template, type + area labels, milestone)
                                    + label `proposition` (not ready while it has it)
                                    + one decision card to the owner
owner's card:  « Oui »        → `proposition` removed    (ready unless blocked; next free slot)
               « Plus tard »  → stays `proposition`       (re-offered at most once, after 4 weeks)
               « Non »        → issue closed as not planned, label kept (never proposed again)
```

- **At most 6 cards a week for all audits**: 2 for security, 2 for maintainability, 2 for proposals (which may use what the other two left, 3 at most), the most valuable first; the rest stays in the run's report. The cards are the owner's attention, not the slots (6 tickets in progress): fewer, better cards. Fewer is better than noise: a run with nothing worth doing says so in one line.
- **No duplicates**: before filing, the thread searches open and closed issues (including the ones closed « Non »).
- **Small and clear**: each proposal is one ticket a thread can finish (Context / Scope / Acceptance criteria / Out of scope), with its cost in a word (petit, moyen, gros) and why now.
- A finding that is a **live security risk** (a secret in the repo, a high or critical advisory with no allow-list entry, an exposed port) is reported to the owner at once, in the run's thread, not batched.

## The routines

### GitHub up to date (first step of every morning run)

Keeps GitHub the single source of truth, so threads and the owner never work from a stale backlog. Decides alone, asks nothing:

- closes issues whose PR merged without closing them; closes epics whose sub-issues are all closed;
- removes `en-cours` from issues no thread works on any more (thread done, failed or stopped) and tells the owner in the weekly review;
- every open issue has a type label, an `area:*` label and a milestone (picks the obvious one, else leaves it for the weekly review);
- checkboxes of an issue's acceptance criteria ticked from its merged PR;
- open PRs: red CI or a conflict with no thread on it is listed for the next morning message;
- updates the « Roadmap Capi » page (statuses, merged items) and the project memory when they drifted.

### Security audit (weekly, Friday)

Reads, never changes production. Inputs: the week's `security.yml` and `container-scan.yml` runs, Dependabot alerts and PRs, the audit allow-list (`.github/security/audit-allowlist.json`: every entry still has its `fix` issue and its reason still holds), the code merged this week against the [ASVS checklist](../security/asvs-l2-checklist.md) and the [threat model](../security/threat-model.md) (new routes and their guards, `@TokenAccess`, logging of private data, CSP, secrets), and `CLAUDE.md`'s privacy rules. Dependabot PRs that are green and not `à-valider` follow the auto-merge rule. Proposals: `fix` issues (area `area:security`).

### Maintainability audit for an AI (weekly, Saturday)

What makes the next thread faster and safer: files and functions that grew too big, duplicated logic, dead code and unused exports, tests missing around domain rules, `CLAUDE.md` and `docs/domain/` that drifted from the code or grew past what a session reads, `TODO` without an issue, slow or flaky tests. One area per run, rotating (API, web, MCP, packages, docs, AI tooling), so a run stays short; the `docs` area comes first when Thursday's review found `docs/domain/` over budget, the « outillage IA » area when it found `CLAUDE.md`, a skill or `DESIGN.md` over budget or drifted, or when the Claude model changed.

- **« Outillage IA »** (AI tooling, after `docs`, #696): what every session loads or follows, listed in [`docs/ai/README.md`](../ai/README.md): the repo skills `.claude/skills/` (each one's steps still match the code and the runbooks it links), `CLAUDE.md` (one line and a link per rule, under its budget, no rule repeated in a skill), `DESIGN.md` (its hand-written components and Do's and Don'ts still match `packages/ui` and the screens merged since), the Skill `skills/capi/` (tool names, methods) and `docs/ai/` itself. Proposals: `chore` refactor issues, each behaviour-preserving with the tests that prove it.
  - **Start with Anthropic's audit** (owner's choice, 2026-12-09): run `/doctor prompt-audit` (Claude Code 2.1.283 or later, through the bundled `claude-api` skill) on `CLAUDE.md`, `.claude/skills/`, `skills/capi/` and `DESIGN.md`, for the session's current model. It reports text written for older models (shouting, forced steps, word limits), paths and commands the repo no longer has, and rules that contradict each other, with a proposed diff; it changes nothing. Its findings become the run's proposals, inside the card budget; a finding that would drop a domain rule of `CLAUDE.md` or a reason the owner gave is not proposed. Unavailable: say so in the recap and do the checks above by hand.
  - **Skills to add or remove** (owner's ask, 2026-12-09): a method that the last threads repeated by hand (the same steps in several PRs or project threads) and that no skill holds is proposed as a new `.claude/skills/` skill; a skill no thread used since the last run, or one that now repeats `CLAUDE.md` or another skill, is proposed for removal or merge. Every addition says its size and keeps `CLAUDE.md`, the skills and their descriptions under the budgets of [`docs/ai/README.md`](../ai/README.md); when there is no room, it comes with what it replaces.
  - What it does not cover stays here: budgets and sizes, `DESIGN.md` against `packages/ui`, the account Skill (Thursday), project memory (Thursday: it is not files in the repo).
  - **A new Claude model**: when the model the routines run on changed since the last « outillage IA » run, the next Saturday takes this area first, out of rotation. Each « outillage IA » run names its model in its recap (`info`) so the next one can tell.

### Product proposals (weekly, Sunday)

Claude proposes evolutions itself: from the roadmap and its milestones, what the merged work now makes possible, gaps between the app, the MCP and the Skill, the mobile audit conventions, and the owner's recurring asks in the project chat. Never from real financial data. 2–3 ideas per run, each with a one-line why and, for a visual idea, the note that it will start with 2–3 mockups. Proposals: `feat` issues.

Mostly the app, and **at most one proposal a week on the owner's workflow around Capi**: the routines themselves, how Claude projects are split, tooling and CI, as an issue in `capi` with `area:ci`. The server and the `infra` repository (Caddy, the portal, backups, Tailscale) belong to the separate « Serveur gbodin.cloud » Claude project since 2026-11-28, which has its own routines: Capi's proposals never cover them. Every proposal says what the owner would have to do himself. A proposal may also be **a new artifact** that would help him understand or follow something; « Oui » makes it.

### Weekly review and artifacts (weekly, Thursday)

- One message: merged this week, started, waiting for the owner, `proposition` cards still open, what the next week's mornings will start.
- Every artifact of the project is read: one that drifted from the code or the roadmap is updated in place (same link); one that no longer serves (a decision taken and recorded elsewhere, a duplicate, a finished test protocol) is **proposed for deletion on one card** with its replacement. Deletion only after the owner's « Oui » on that card.
- **Claude's context** (every thread loads `CLAUDE.md`, the memory index and what it recalls, so less to load is faster, cheaper and less error-prone; the owner's ask, 2026-11-28):
  - Measure and note in the recap (`info`, sizes only): `CLAUDE.md`, the memory index `MEMORY.md`, the memory files, the skills and the Skill `skills/capi/`. Budgets of what the repo holds (`CLAUDE.md`, skills): those of [`docs/ai/README.md`](../ai/README.md), never restated here; memory: `MEMORY.md` under 3 KB, each memory file under 4 KB. Run `pnpm ai:inventory`: when `docs/ai/README.md` changed (sizes), a `docs` PR, auto-merged.
  - **The account Skill against `skills/capi/`** (#696): the account Skill only changes when the owner uploads it again ([MCP › Skill](../domain/mcp.md)). Compare the session's synced copy of it (`~/.claude/skills/synced/*/capi/` in a cloud session) with `skills/capi/` on `main` (`diff -rq`). A file missing or different: one recap item `attente` « Réinstaller le Skill » and one line in the week's message asking him to run `pnpm skill:zip` (or download it from Menu › Assistants › Le Skill) and upload the zip on claude.ai. No synced copy found: say « Skill du compte non vérifié », never guess.
  - **`DESIGN.md` against the UI** (#696): `pnpm lint` already checks its tokens against `globals.css`; here, read the screens and `@capi/ui` components merged this week (`visuel` PRs) against its components and Do's and Don'ts. A drift is noted in the recap (`info`), not fixed here.
  - **The « Capi, design system » page** (https://claude.ai/artifact/TtMycScxw1XyD5DWTXvK6e, the owner's ask, 2026-12-28; it replaced « Design système Capi » on 2026-12-29): the charter, the tokens light and dark, each component, full screens of the app, the web on a phone and the web on a computer, the choices per page and the inconsistencies. Its previews are the real rendered code, never redrawn. Rebuild it from `main` every week: `sh /mnt/project-files/design-system-capi/refaire.sh <repo>` with the web and the API running on demo data (what it needs is at the top of the script), look at `/home/user/ds/snaps`, then publish the files that changed to the same link (`publish_files`, `patch`, `project/design-system.json` last, after reading the live one). The app's photos come from the last « iPhone screenshots » run on `main` (`capture/iphone.sh`): upload them again only when a screen changed. The words are hand-written in `src/`: when a `visuel` PR of the week changed a component, a page's choice or a rule, update its line there first, and `src/incoherences.md` when a gap was closed or opened. One recap item (`info`) « Design système à jour » with what changed.
  - Project memory, decided alone: fix wrong or stale entries, merge duplicates, delete what the repo or GitHub now records (merged tickets, decisions in an ADR or `docs/domain/`, finished plans), keep the index one line per subject. Never delete a preference or a rule of the owner's; never write a secret.
  - `CLAUDE.md`, `docs/domain/`, a skill or `DESIGN.md` over budget, drifted or repeating each other: not changed here. The next Saturday's maintainability audit takes the « outillage IA » area (`docs` for `docs/domain/`) and proposes the move (details to `docs/domain/`, every rule kept, one line left in `CLAUDE.md`), inside its card budget.
- **Release proposal**: when `main` has commits the latest `v*` tag does not and the latest staging deploy is green, one card « Mettre en prod vX.Y.Z ? » ([version rule](deploy.md#version-numbers)) with the changes in plain words and the link to Actions › Staging, following the `capi-release` skill (#906). After « Oui », the review's thread creates the tag as that skill says; the owner approves `production`. Never a tag without that « Oui ».

### Month-end reminder (monthly, the 1st)

One message: import the month's statements in Capi, then ask Claude for the « Bilan du mois » (Skill `capi`). With the Capi tools, it names the accounts still to import by type only, never amounts or labels; it imports, categorizes and closes nothing. After the re-import (#483) it will propose replacing the owner's separate Drive-based monthly task.

### The server is another project's

Server health (disk, certificate, backups, server ≟ `infra` `main`) is checked by the « Serveur gbodin.cloud » Claude project, not here (#613 closed). What stays in `capi` is what runs from this repository: staging and production deploys; the previews run from [apercus](https://github.com/GregoireBDN/apercus).

## Change or stop a routine

Ask the coordinator: the scheduled tasks are named « Routine … Capi ». The owner can pause one, change its day or time, or ask for a run now.
