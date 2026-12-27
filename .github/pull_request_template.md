## Summary

<!-- What does this PR change, and why? -->

Closes #

## Aperçu

<!-- Every PR that gets a preview: a short French title on the first line (≤ 80 characters), then one French sentence saying what changes for the owner. The previews panel shows them instead of the English title. Example:
Comptes sur une ligne
Chaque compte tient sur une seule ligne, sur ordinateur aussi.
Delete for PRs without a preview. -->

## À tester

<!-- Every PR that changes the app (it gets a preview): 2 to 5 numbered French steps for the owner on the preview, each « Écran › action → ce qu'il doit voir », optionally starting with the page's path in backticks. Shown on « 🧪 Tester » in the previews panel (#644). Example:
1. `/comptes` Comptes › regarde la liste → chaque compte tient sur une ligne
Delete for PRs without a preview (docs, MCP only, CI).
A PR that touches `skills/capi/` (preview or not) keeps this section with the step « Réinstaller le Skill : `pnpm skill:zip`, puis claude.ai › Réglages › Fonctionnalités › Skills › remplacer « capi » par `dist/skill-capi.zip` » (#695). -->

## How tested

<!-- Commands run, scenarios checked manually, screenshots for UI changes. -->

## Checklist

- [ ] Tests added or updated (required for import / parsing / dedup / categorization logic)
- [ ] New rules on data are enforced by the database too (check / foreign key / unique / trigger in the migration, existing rows fixed or counted, one spec per constraint); new tables have their `set_updated_at` trigger
- [ ] `pnpm lint` passes
- [ ] `pnpm check-types` passes
- [ ] `pnpm test` passes
- [ ] No real financial data (CSV rows, labels, amounts, balances, account numbers) in code, fixtures, logs or this description
- [ ] A screen changed: looked at in the Expo app, the web on a phone and the web on a computer (aligned, no feature lost), or the issue for the one left is linked (`docs/domain/three-versions.md`)
- [ ] Docs updated if behaviour or conventions changed (`CLAUDE.md`, `docs/domain/`, `README.md`)
