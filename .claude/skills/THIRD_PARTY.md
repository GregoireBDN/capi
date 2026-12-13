# Third-party skills

Design skills copied from outside the repository, verbatim, at a fixed commit (the owner's choice, 2026-12-13): never edited here, so they can be compared with their source and updated as a whole. Each folder keeps its licence. Our rules win over theirs: `DESIGN.md`, the `capi-design` skill and the owner's choices come first (`capi-design` says when to call them).

| Skills                                                                                                                                                                                                                                                                                                                              | Source                                                                                                     | Commit                                     | Licence    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------- |
| `impeccable` (with `scripts/`, live mode left out) and `.claude/agents/impeccable-*.md`                                                                                                                                                                                                                                             | [pbakaus/impeccable](https://github.com/pbakaus/impeccable), `.claude/skills/impeccable/`, version 4.13.11 | `d1820ca390ed5b71e9368bedfff946e2848848dd` | Apache 2.0 |
| `emil-design-eng`, `apple-design`, `mobile-native`, `gestures`, `animate`, `choreograph`, `review-animations`, `improve-animations`, `find-animation-opportunities`, `remove-animations`, `interrupt-ui`, `animation-performance`, `animation-vocabulary`, `fix-layout-shift`, `break-ui`, `prototype`, `learn-taste`, `ask-sonner` | [emilkowalski/skills](https://github.com/emilkowalski/skills), `skills/`                                   | `8191efe18fc813cc77854c0b7dc10960d18130fa` | MIT        |

## Impeccable's engine

`impeccable/scripts/impeccable` downloads a prebuilt program (about 24 MB, from the GitHub releases of pbakaus/impeccable) into `~/.impeccable/` on its first call, checks it against `engine-checksums.txt` and runs it, unsandboxed. The owner asked for the full install, wherever he works (2026-12-13). It is a tool for sessions only: never a dependency of the app, its images or CI.

- **Detector**: `.claude/skills/impeccable/scripts/impeccable detect apps/web/src packages/ui/src`. Its findings are advice; `DESIGN.md` wins.
- **Usage data**: turned off by `IMPECCABLE_NO_TELEMETRY` in `.claude/settings.json`.

## Left out on purpose

- **Impeccable's live mode** (`scripts/live-browser*.js`, `scripts/modern-screenshot.umd.js`): Semgrep, a required check, refuses these browser scripts (dynamic regular expressions, `postMessage` to any origin), and Capi's CSP (`apps/web/src/lib/security-headers.ts`) would not load them, in dev either. The scan is not loosened for them.
- **Impeccable's hooks**: `npx impeccable install` also wires its engine on every session start, edit and end of turn. Not committed: the engine runs only when a skill calls it.
- **Emil Kowalski's** `animate-expo` and `write-swift` (React Native and Swift, not our stack), `pick-ui-library` (libraries are chosen by our own rules) and `ask-emil` (a router over the skills left out).

## Update

From a clone of the source at its latest commit, replace each folder above by its new copy (same file list, the licence beside it), update the commit here, run `pnpm ai:inventory`, and read the diff for anything that contradicts `DESIGN.md` or asks to run another downloaded program. `.gitignore` ignores `data/`: add `impeccable/scripts/data/` with `git add -f`.
