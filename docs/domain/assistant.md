# The assistant (#1667)

A field where the user asks Capi something in their own words, and Capi answers with its own figures. **No paid AI, no key**: a request is recognised by comparing it with example phrases, never written by a model. What it cannot do goes to the user's own Claude (the MCP server, [`mcp.md`](mcp.md)).

Being built: this file covers what exists (#1668, understanding a question; nothing on screen yet).

## In short

- **It recognises, it does not write.** Every answer is built by Capi from the services the pages use, so a figure is right or absent, never made up.
- **Not sure means asking.** Under a share of the votes (`sureFrom`), it offers up to three requests rather than answering beside the question.
- **A question is never stored nor logged**, whole or in part (Privacy rules).
- **The exam is never taught.** A phrase of `exam/` never goes into `phrases/` (spec); a wrong answer is fixed by adding _other_ ways of saying it.

## How a question is understood

Code: `apps/api/src/assistant/`.

1. **Which request** (`recognise.ts`): the question is compared with the 871 example phrases of `phrases/`; the closest vote for their request. Two ways to compare share those phrases:
   - **by words** (`words.ts`): shared words, pairs of words and pieces of words, so that a typo or a plural still counts. A few milliseconds, no memory: always there, and enough for tests, staging and previews;
   - **by the engine** (#1669, not built): a small sentence model on the server.
2. **The details** (`reading/`): the amount (« 42,50 € », « 12€50 », « cent vingt euros »; exact cents, never `parseFloat`), the days (« hier », « en novembre », « sur 6 mois », in Europe/Paris), and the names: categories, accounts, people, envelopes of the user, typos forgiven, with everyday words for Capi's own categories (`category-words.ts`). A name said as well as another one is left out, never guessed.

« Fin du mois » and « par mois » are not days: the first is the forecast, the second a rhythm. A month's name is the last one of that name.

## The requests

`intents.ts` lists the 36 requests, what the assistant does with each (answer, prepare an entry, open a page, hand over to Claude, talk) and the module each belongs to. A module switched off hides its answers, it changes no figure ([`modules.md`](modules.md)).

To add one: its line in `INTENTS`, at least ten example phrases, at least two exam phrases. The spec refuses less.

## The exam

219 phrases never used to build it, written the way people talk. `pnpm --filter @capi/api assistant:exam` prints the score and each mistake; the spec keeps a floor.

| 2026-12-29                  | By words | By the engine (measured apart, #1669) |
| --------------------------- | -------- | ------------------------------------- |
| Understood at the first try | 74 %     | 87 %                                  |
| Among the three offered     | 89 %     | 94 %                                  |
| Sure of itself, and wrong   | 3 %      | 3 % (`sureFrom` 0.6)                  |

`sureFrom` was set on the exam, the other settings on the example phrases alone.
