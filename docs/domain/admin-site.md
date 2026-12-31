# The admin site (#1682, #1683)

Where the owner runs the test of Capi: who is a tester, how far each one got, how long, what stops them. The owner's choices (2026-12-29): **a site of its own**, testers shown by **first name, step, days, time and blockages**, everything else without a name. What is counted and kept: [`usage.md`](usage.md).

## In short

- **Nothing of anyone's money**: no amount, balance, label, bank, file or typed text, on any page or in `GET /api/admin/usage`. The only thing read from an account is that one exists, and since when.
- **A figure says of how many people** (« 6/10 »), never a percentage; its goal is in the panel a tap opens. One person's gap never says « Ça bloque ».
- **On the tailnet only** (ADR 0010): the site answers 404 to a request from the public edge (`X-Capi-Edge: public`, even beside another value), and the API refuses `/api/admin/*` there as before. With `EDGE_HEADER_REQUIRED=true` in its container, the same setting as the API, it fails closed (#1749): only `tailnet`, alone, is served, and a request with no edge or one Caddy never names answers 404 (the container's healthcheck names the tailnet itself).
- **Drawn with Capi's own shapes** ([the charts](#the-charts)); a blockage keeps one colour everywhere, a person is their initial on [the one blue](web-conventions.md#list-rows-discs-and-facts-1101), grey before their account is made.

## The site

A second front built from the web app's code (`apps/web/src/admin/`), so it has Capi's components, sign-in, themes and typed client, and nothing else to keep in step.

- `vite build --mode admin` (part of `pnpm build`) reads `src/admin/routes/` and writes `.output-admin`; `pnpm --filter @capi/web dev:admin` serves it on port 3100 beside the API. Its own manifest and icons are in `public-admin/`; no service worker, `noindex`.
- **Never in Capi**: ESLint refuses an import of `#/admin` outside `src/admin`, so no public page carries any of it. The other way round is fine: the site takes what it needs from `components/`.
- **Same image** as `web` (`/app/admin` in `capi-web`), started by the `admin` service of `docker-compose.prod.yml` with the `admin` profile. Caddy sends `admin.capi.<domain>` to `capi-admin:3000`. Turning it on: [production stack](../runbooks/production-stack.md#admin-site-1682).
- **Who gets in**: the admin account ([several users](several-users.md#admin-account-704)). Any other account lands on `/refused` (« Ici, il faut le compte admin », « Changer de compte »), and the API answers it 404.
- **The admin account opens here only** (#1764): once this site has served it, Capi and the phone app send it here ([the rule](auth-and-sessions.md#the-admin-accounts-own-site-1764)).
- **Pages** (`ADMIN_TABS`): Accueil, Testeurs, Retours ([what they send](feedback.md)), Usage, Blocages in the tab bar of a phone, with Messages ([what some users see at their next opening](announcements.md)) and Réglages (« Claude lit les retours », [#1701](feedback.md#read-by-the-owners-claude-1701)) in the header (`ADMIN_HEADER`), on the same addresses as Capi's (`/settings/account`, `/settings/security`).
- **On a computer, a column that says something** (`shell/Column.tsx`, the owner's « Colonne utile », 2026-12-29: the first one was « un peu vide »): « Capi » with a **crown on its i** (`AdminMark.tsx`, « admin » left out as one word too many; the crown alone is the favicon, `public-admin/icons/`), the pages as **Capi's own rows** (`SIDEBAR_ROW`, one look for both columns: « pas la même police et les mêmes icônes »), testers counted in grey, new feedback and blockages in the blue pill of what waits, « À aider » as a card (five people at most, what stops each under their name, a tap opens their panel by `/testers?tester=<id>`), Réglages at the end.
- The admin pages still in Capi (`/admin`) go once the owner has signed in here in production (#1684).

## The figures (`GET /api/admin/usage`)

`AdminUsageService` gives the testers, their days and blockages, and the weekly counts; `@capi/shared/usage-reading` turns them into what the pages say. **A reading rule lives there, never in a page.**

| Question                         | « Oui » when                               | Goal |
| -------------------------------- | ------------------------------------------ | ---- |
| Ont ouvert Capi cette semaine    | a minute in the last 7 days                | 6/10 |
| Ont créé leur compte             | the account exists                         | 8/10 |
| Ont ajouté leurs chiffres        | a first account exists                     | 7/10 |
| Sont revenus un autre jour       | a second day                               | 6/10 |
| Viennent encore après 2 semaines | seen again 14 days or more after making it | 5/10 |

- **The goals are starting points**, constants of `usage-reading.ts`: the owner changes them once he has seen a first week.
- **Verdict**: « Trop tôt » under 3 people, or while the ones who just arrived could still reach the goal; « Bien » at the goal; « Ça bloque » when more people are missing than one, or a tenth; else « À surveiller ».
- **Who refuses to be counted** leaves N wherever only the counters can tell.
- **Time** is the mean of those who came this week; a line a person under it shows when one long evening makes it.
- **Blockages** of the last 14 days, by how many people met them: from 3 in 10 « À corriger », then « À surveiller », alone « Un seul cas ». « Début abandonné » is dropped for someone who has added their figures since.
- **Pages and gestures**: the best of this week and the last one; on several platforms the highest, never the sum.
- **Testeurs** sorts people by what to do: À aider, Ne viennent plus, Viennent d’arriver, Ça roule, Pas encore venus, Pas comptés.

## The charts

`apps/web/src/admin/charts/`. The owner refused the first ones (rings of beads, bubbles, an abacus: « alambiqués », 2026-12-29) and set what holds for any chart added here:

- **A shape Capi already has**, simple, not a new one: the arch of Abonnements (`Came`, a part for each tester, laid out by `arch-parts.ts`).
- **Minutes are full bars lying down** (the owner's « Barres », then « je mettrai en horizontal chaque barre », 2026-12-29), everywhere: a line a person (`TimeRows`), a line a day (`DayRows`), today first. **Never every day at once**: the home shows a week, a person's panel the last five days they came; « Voir plus » opens the calendar below. The counters keep three months. Never the boxes below: time is measured, people are counted.
- **Every date is a calendar, a month at a time** (#1716, the owner's « Cases qui se remplissent », 2026-12-29, over rings and tinted days): `/dashboard/time` (`TimePage`, the month in the address, ‹ › and ← →, from the first tester's month to this one) and « Voir plus » in a person's panel. `MonthDays` draws a card a day (`DayCell`) that fills up with blue, a full one being the longest day since the start, said under it (« Case pleine = 30 min, le jour le plus long »: he asked what fills up); who came as small faces where the calendar is wide (680px), the bubble says how long each. A day before the first visit or to come is a faint figure, out of the count. The big figure is the month's and never moves under the pointer.
- **One list for everything else** (`StepRows`, « avec les petits steps, c'est top », « uniformiser tout ça »): a line each, boxes that fill up, the figure at the end. A box is a tester (`BlockRows`, `CountRows`), **never a step**: beside « 5 min » in Testeurs the four boxes were read as minutes (« je comprends pas à quoi ça sert les steps »), so a tester's line has all their time as a bar and their step in a word (`tester-line.tsx`). A list goes down the page, never across: there is more room that way. Refused on the way: squares (empty on a wide screen), little phones filling up (« stylé, mais c'est pas visuel »).
- **Only the drawing is in the card**: the title, the one big figure and the legend stand on the page (`ChartBlock`).
- **The bubble follows the pointer** (`useBubble`) and says who or how much; the page's figure never changes under it. Each mark carries the same words for a screen reader.
- **Few words**: the gauge says « 6/10 », as big as its arch lets it be, never the 6 alone (« ça fait un peu ridicule »). Whether that is good is said by the panel, with the goal.
- « Où ils en sont » (`StepLines`, laid out by `step-lines.ts`): one line a person, leaving the bundle at the step where they are; orange when something stops them.
- **On a computer first**: the owner hardly ever opens the admin on a phone. From 3 to 50 testers (never more, he says), light and dark, and nothing cut at 320 px: look at both ends when a chart changes.

## Choosing the testers

The switch « Testeur » of a person's panel (`TesterSwitch`): on at once; off asks first, since the database deletes what was counted with their name. A friend sent a link nobody opened yet (#1693) counts as invited everywhere, without the switch: there is no account to count.

**The panel holds only what serves** (the owner, 2026-12-29): the time, the steps, the switch, and « Supprimer le compte » as a quiet line (`UserSheet` `light`). « Écrire », the last visit and « Suspendre » are gone (« ça sert à quoi ? »): taking a tester off or deleting their account is enough. `POST /api/admin/users/:id/suspend` stays, for an account that must be shut without losing its data; a suspended one still shows « Réactiver ».

## Try it

`pnpm db:demo` adds nine invented testers (`database/demo/demo-testers.ts`): one stopped by their statement, one who no longer comes, one who refuses. Sign in with `usertest+admin@finances.test`; the code of the second step arrives in Mailpit. A preview of a pull request has no admin site: look at it on staging or locally.

## Three versions

A tool for the owner alone: the site, on a phone (installable) and on a computer. The Expo app has none, on purpose: it is what the testers install.
