# Runbook — starting tickets (morning routine and refills)

From Wednesday to Sunday (#601; Monday and Tuesday are rest days, see [routines](routines.md)), the Claude project starts the next ready tickets by itself, one development thread per ticket, **up to 6 at once**. The owner never labels or writes anything for a ticket to start: every ticket that waits for nothing is ready, and he only answers decision cards and tests previews from the phone. Nothing runs on the server or on the owner's Mac (the agents stay in Claude Code's cloud; previews run on the server, [previews runbook](previews.md)).

## In short

Moved word for word from `CLAUDE.md` by #626, which keeps a one-line summary of each and links here.

- **Morning routine** (#601, this page): from Wednesday to Sunday (the owner's week starts on Friday, when his weekly limit resets; Monday and Tuesday are rest days) the Claude project starts every ready issue in roadmap order, one thread each, `prêt` → `en-cours`, at most 6 open `en-cours` issues (3 visual) at once, one migration at a time: at 6:00, 12:00 and 18:00 Europe/Paris and as soon as an issue closes. Ready is computed, never set by hand: no open GitHub « blocked by » issue, not an epic, `à-toi`, `proposition` or `pas-maintenant` (owner's rule, 2026-11-29); a closing thread relabels the issues it was blocking. A thread decides alone how to build its ticket and auto-merges non-visual PRs; it asks the owner by decision card for a visual direction (2–3 mockups), a `visuel` PR (preview link, « Fusionner · Corriger »), an `à-valider` PR, a change of scope or anything irreversible; releases go through `/capi-release` and the owner's « Oui » (#906). Follow-up work becomes a new issue (with its « blocked by » link if it waits for one). The other routines (the morning brings GitHub up to date first; security audit on Friday, maintainability on Saturday, product proposals on Sunday, at most 6 cards a week; a Thursday review of the week, the artifacts and a release proposal; a month-end reminder on the 1st) file `proposition` issues with one decision card each, « Oui » removing the label: [`docs/runbooks/routines.md`](routines.md).

## Auto-merge

- **Auto-merge** (#600): `.github/workflows/pr-labels.yml` labels a PR `visuel` when it changes `apps/web/**`, `apps/mobile/**`, `packages/ui/**` or `apps/ui-docs/**` (the owner tests it on the phone), and `à-valider` when it changes `apps/api/drizzle/**`, `apps/api/src/auth/**`, `.github/workflows/**`, `deploy/**` or a `docker-compose*.yml` (the owner reads it). A development session that opens a PR waits for that workflow (a few seconds), then, if the PR has **neither label**, enables auto-merge (squash) with its own GitHub access, never with `GITHUB_TOKEN` (a merge by it would not start staging); the four required checks still gate it. A labelled PR waits for the owner; a `visuel` one always says **what to test** (2–5 steps: screen, action, what he should see) in its « À tester » section, on its card and on the « Routines Capi » page ([morning routine](#decision-rules)), and the workflow turns auto-merge off on it if anyone enables it or a later push adds a label. A release to production needs the owner's « Oui » on a card before the tag and his `production` approval before the deploy (#906).

## When a ticket is ready

Readiness is computed, never chosen by hand (owner's rule, 2026-11-29: « tous mes tickets sont prêts, sauf ceux qui dépendent d'un autre »):

- **A dependency is a GitHub « blocked by » link** (the issue's Relationships › Blocked by; REST `issues/<n>/dependencies/blocked_by`). A sentence like « after #n » in a body is not one: whoever files or tidies an issue that truly waits for another adds the link. Epics and their sub-issues are not dependencies.
- An open issue is **ready** when none of its blockers is open, and it is none of: an `epic`; labelled `à-toi` (the owner's own task, such as a re-import with his data); labelled `proposition` (an idea from an audit the owner has not said « Oui » to, see [routines](routines.md#how-a-proposal-becomes-work)); labelled `pas-maintenant` (the owner set it aside); `area:infra` work on the server (it belongs to the « Serveur gbodin.cloud » project).
- The label **`prêt`** shows it: every run and every finishing thread recomputes it, adding it to ready issues and removing it from those that gained an open blocker. **When an issue closes, the issues it was blocking become `prêt` at once** if it was their last open blocker: the closing thread does it (REST `issues/<n>/dependencies/blocking`), and the next run catches anything missed.

| Label            | Set by                                | Meaning                                                              |
| ---------------- | ------------------------------------- | -------------------------------------------------------------------- |
| `prêt`           | computed (runs and finishing threads) | waits for nothing: the next free slot may start it                   |
| `en-cours`       | the run, when it starts a thread      | a thread works on it; counts towards the 6 until the issue is closed |
| `à-toi`          | the owner or a thread                 | the owner's own task, never started by a run                         |
| `pas-maintenant` | the owner                             | set aside; ready again when he removes it                            |

- On start the run **replaces** `prêt` with `en-cours` (so a ticket is never started twice).
- **At most 6** open `en-cours` issues, of which **at most 3 visual** (`area:web`, `area:ui` or `area:mobile`, the PRs that get the `visuel` label): the server keeps 3 previews for all projects ([apercus](https://github.com/GregoireBDN/apercus)), and the owner tries the phone app himself too. Closing the issue (its PR's `Closes #n`) frees the slot. A thread that stops without closing it (the owner says stop, the ticket is split or abandoned) removes `en-cours` itself and lets the next run recompute `prêt`.
- **No collisions**: never two tickets in progress on the same screen, the same MCP tool or the same file a ticket names; **one database migration at a time** (a ticket that adds one waits while another thread holds one). A ticket skipped for that stays `prêt` and goes first next time.
- Follow-up work found by a thread becomes a new issue, `prêt` like any other unless it waits for one (then it gets its « blocked by » link).

## When tickets start

Slots are filled as soon as they free up, so the day is not limited to one batch:

- **On every close**: a development thread whose issue closes (its PR merged) relabels the issues it was blocking, then messages the coordinator « place libre ». The coordinator runs the choice below at once and starts the next ticket, any day the routines run.
- **Scheduled refills** at **6:00, 12:00 and 18:00** Europe/Paris, Wednesday to Sunday (the scheduled task « Routine du matin Capi »). The 6:00 run brings GitHub up to date first; the others only recompute `prêt` and fill the free slots. They catch a slot freed by a thread that stopped, a ticket unblocked by hand, an owner's « Oui ».
- The owner can always ask the coordinator to start a given ticket now.

## The run

The scheduled task wakes the project's coordinator, which starts a thread « Routine du matin du <date> » (« Relance de 12 h / 18 h » for the others; the refill on a close is done by the coordinator itself). It:

1. at 6:00 only, brings GitHub up to date first ([routines](routines.md#github-up-to-date-first-step-of-every-morning-run)): closed issues, `en-cours` left behind, labels, milestones, the roadmap page;
1. recomputes `prêt` on every open issue (above);
1. counts the open `en-cours` issues: `6 − count` slots, and `3 − visual count` for visual ones (none: nothing starts);
1. orders the `prêt` issues **by the « Roadmap Capi » page** (its order of chantiers and lots), then by milestone, then oldest first, and takes them in that order, skipping one that would collide (same screen, file or MCP tool, a second migration, a fourth visual);
1. for each issue taken: `prêt` → `en-cours`, then hands the list to the coordinator (number, goal in French, link), which starts one thread per issue named after its goal, with a link to this page;
1. posts **one short message** in the project chat only when something started or waits for the owner: started, waiting for him (a decision card or a preview to test, with links), merged since the last run.
1. writes its recap to the « Routines Capi » page (`runs` collection, routine `matin`, see [routines](routines.md#every-run-leaves-its-recap-on--routines-capi-)): started tickets as `demarre`, cards and previews waiting for the owner as `attente`, merges as `fusionne`. A refill rewrites the same day's document (`matin-<date>`), adding its items. Every run and every refill also rewrites the ticket queue shown under « Tes tickets »: `set` in the collection `queue`, `doc_id` `current`, `{ "at": "<ISO time>", "encours": [{ "n": 512, "title": "few French words", "url": "<issue link>" }], "prets": [… in the order they will start], "bloques": [{ …, "by": [546] }] }` (titles only, no financial data).

The coordinator is the only one that starts threads; a scheduled task can only wake it.

## Decision rules

What a development thread decides alone, and what goes to the owner. When in doubt, ask.

**Decides alone**

- How to build what the issue says: code layout, names, tests, refactors inside the ticket's scope.
- Following `CLAUDE.md` and `docs/domain/` (they win over the issue's wording when they conflict on a domain rule; the thread says so).
- Fixing its own failing checks, review comments from bots, rebases on `main`.
- Splitting off follow-up work as a **new issue** (ready like any other; a « blocked by » link if it waits for another one).
- A non-visual PR (no `visuel` / `à-valider` label): enables auto-merge (squash) as soon as the labels workflow has run ([Auto-merge](#auto-merge), #600). The four required checks gate it.

**Asks the owner, with a decision card (2–4 options, one recommended)**

- **A visual direction** (a new page, a redesigned screen, anything the owner will see): 2–3 mockups first, shown as images on the card, before writing the screen. The thread keeps working on the recommended one while it waits.
- **A visual PR ready** (`visuel`): the preview link `https://capi-pr-<n>.gbodin.cloud` and a card « Fusionner · Corriger ». The owner tests on the phone; « Corriger » comes with what to change. The thread never merges a `visuel` PR without the owner's choice.
  - **What to test, always** (owner's rule, 2026-11-28): 2 to 5 French steps, each a screen, what to do and what he should see (« Comptes › touche un compte → la liste tient sur une ligne »), demo data only. The same steps go in three places: the PR description's « À tester » section (numbered, `Écran › action → ce qu'il doit voir`, an optional leading `` `/path` `` of the page; the previews panel shows them on « 🧪 Tester », #644, so every PR that changes the app has it, not only `visuel` ones), the decision card, and the « Routines Capi » page: `set` in the collection `tests`, `doc_id` `pr-<n>`, `{ "pr": <n>, "title": "few French words", "url": "<PR link>", "preview": "https://capi-pr-<n>.gbodin.cloud", "steps": ["…"], "at": "<ISO time>" }`. The page lists them under « T'attend ». The thread rewrites the document when the steps change and deletes it once the PR is merged or closed.
- **A PR labelled `à-valider`** (migration, auth, workflows, deploy, compose): the PR link and what to read; the owner reviews and merges.
- A choice that changes the ticket's goal or scope, a product question the issue doesn't settle, or a domain rule that would change.
- Anything that cannot be undone: production, data on the server, a message sent outside the project.

**Never, in any thread**

- A production release outside the `capi-release` skill: a `vX.Y.Z` tag only after the owner's « Oui » on its card, and the `production` approval stays his ([deploy runbook](deploy.md#who-creates-a-release)).
- Pushing to `main`, skipping or disabling a test to get green, real financial data anywhere.
- Starting another ticket: one thread = one issue = one PR (or a short series for one issue). When its issue closes, it relabels the issues it was blocking and tells the coordinator a slot is free; the coordinator starts the next.

## Owner's side

- Nothing to do for a ticket to start: it starts when it waits for nothing and a slot is free.
- Make a ticket wait: add a « blocked by » link on GitHub, or the label `pas-maintenant` (remove it to release it). Keep one for himself: `à-toi`.
- Stop one: tell its thread, or remove `en-cours` and close or relabel the issue.
- Start one now, change the times or the number of slots, pause: ask the coordinator (the scheduled task « Routine du matin Capi »).
