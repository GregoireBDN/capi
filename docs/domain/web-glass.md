# Web: glass (verre)

Part of [web conventions](web-conventions.md), split by #627. The domain rules, workflow conventions and architecture of [`CLAUDE.md`](../../CLAUDE.md) apply here too.

The design system in short (tokens generated from `globals.css`, the look, the Do's and Don'ts) is [`DESIGN.md`](../../DESIGN.md) (#693); this file keeps the details and the owner's choices.

## Direction E « Net chiffré » (#1087)

Since 2026-12-13 (epic #1099; mockups and the owner's choices on #1086) the whole app flips by its tokens and by what the glass utilities mean, not page by page:

- **Flat on the page**: white cards (`#fff`, graphite `#171a26` in dark) with one soft shadow (`--glass-shadow-md`), no sheen (`--glass-edge` and `--glass-solid-edge` draw nothing), no hollow (`--glass-field-inset` draws nothing, `glass-bar` is a flat `--glass-fill` track); `glass-pill` is a flat tint and `vivid-pill` a flat colour.
- **Glass only for what floats**: the phone's tab bar keeps its frosted `glass-lens` (the owner's choice), sheets, dialogs, popovers and menus keep `glass-panel` with its blur and the only sheen left (`--glass-panel-edge`).
- **No card around the top of a screen**: the big figure, its bar and its legend sit on the page; cards only for what is tapped (budget rows, category cards, actions). Pages move to it in their own issues.
- **One big figure** per screen in narrow Instrument Sans (`font-figure`, #1162, its own self-hosted file with the width axis): 56px on a page, 50px in a card, whole euros rounded half up (`wholeEuros`). Rows keep Instrument Sans bold at its normal width, with cents.
- **One action colour**: `--primary` (`#2f63e1`, `#5b8cff` with dark text in dark) for every key and the +; `glass-key` is flat.
- **Dark is graphite** (`#0b0d14` page), neutral ink, the same blue; amber text `#f5c25a` (`--warning`).
- **Readability kept**: 64px rows, amounts bold at 22px, lists at 19px, no extra small captions.

The utilities keep their names until the clean-up issue renames them; the table below says what each draws now.

## Verre (glass)

The look the owner chose for the whole app (#503, recipe « A · Givré », the month bar of #502 extended).
Tokens and utilities in `packages/ui/src/globals.css` (#504), shown over a busy page in Storybook « Foundations / Verre ».
The redesign (#505–#509) moved every family onto them and #510 swept what was left: no old token, no divider, no hand-set `bg-popover` or ad hoc shadow remains in `apps/web`.

| Utility                       | Where                                         | What                                                                                                                                            |
| ----------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `glass-chrome`                | month bar, the chrome surface                 | `--glass-chrome` (90 %), blur `--glass-blur`, shadow below, no sheen, no line                                                                   |
| `glass-panel`                 | sheets, dialogs, popovers, menus, toasts      | `--glass-panel` (`--popover` at 94 %), blur, sheen (`--glass-panel-edge`), `shadow-glass-lg`                                                    |
| `glass-lens`                  | the phone's tab bar (#709)                    | `--glass-lens` (`--popover` at 60 %), 6px blur + 180 % saturation so the page shows through, white rim (`--glass-lens-edge`), `shadow-glass-lg` |
| `glass-card`                  | cards on the page                             | opaque `--card`, one soft shadow `--glass-shadow-md` (E), no sheen, no ring, rows separated by space                                            |
| `glass-well`                  | a segmented control's thumb                   | opaque `--card`, `--glass-shadow-sm`, no sheen                                                                                                  |
| `glass-bar`                   | the month toolbar's bars (#505), tracks       | flat `--glass-fill` since E (it was a white hollow bar), no border                                                                              |
| `glass-key`                   | a chosen option tile (`OptionList`)           | flat `--primary` with `--primary-foreground` text since E, darker on hover and press                                                            |
| `glass-pill`                  | the dashboard's tracked budgets (2026-12-05)  | since E a flat pale tint of `--fill` (set inline), like `flat-fill`                                                                             |
| `flat-fill`                   | the dashboard's tracked budgets (2026-12-11)  | a flat pale tint of `--fill` (set inline), no sheen nor shadow, on a white `glass-card` row; replaced `glass-pill` there (« B · Teinte plate ») |
| `vivid-pill`                  | the dashboard's « Le mois » bars (2026-12-12) | the full colour of `--fill` (set inline), flat since E; sits in a `glass-bar` track, grows once unless motion is reduced                        |
| `glass-field`                 | fields, search bars, pickers (#507)           | a faint fill, no hollow since E, no border; `-filled` a card once filled, `-focus` primary edge and glow, `-invalid` red tint and edge          |
| `font-figure`                 | the one big figure of a screen (#1162)        | Instrument Sans `wdth` 75, weight 640, tabular figures, `-0.02em`; 56px on a page, 50px in a card, whole euros                                   |
| `glass-overlay`               | behind a sheet or a dialog                    | light veil, 2px blur                                                                                                                            |
| `bg-glass-fill`               | secondary and icon buttons, a segmented track | ink at 5 % (`#14161c0d`, `#eef0f512` in dark), no border                                                                                        |
| `shadow-glass-primary`        | the solid primary button                      | a soft shadow in the primary colour                                                                                                             |
| `glass-solid`                 | every solid button (#506)                     | a soft shadow in its own colour (`--glass-tint`), no sheen since E, composes with focus rings                                                   |
| `text-glass-muted-foreground` | muted text on the chrome and on panels        | `--foreground` at 75 % (`muted-foreground` drops to 3.7:1 when black content is under the chrome)                                               |

**Fields** (#507, the owner's « B · Creusé »): every field of `@capi/ui` (`Input`, `SearchField`, `InputGroup`, `Textarea`, `PasswordInput`, `InputOTP`, `DateField`, `NativeSelect`, `FilterControl` / `FilterToggle`) is a `glass-field` hollow while empty and rises once filled (`glass-field-filled`;
`:placeholder-shown`, so a field without placeholder gets « »); a field-like button hand-rolled in `apps/web` (e.g. `CategoryPicker`'s trigger) takes the same classes from `fieldSurface` (or `fieldGroupSurface` for a box around its control, `@capi/ui`) and `glass-field-focus` while its list is open.
Focus and invalid are box shadows only (no layout jump), the edge ≥ 3:1; an error also shows an icon (`FieldError`).
A chosen filter is tinted with its value's colour, its name small above the value inside the control.
A filter control opening a popover is one button set or not (#544, the owner's « A.
Comme un champ rempli »): « 🏛 Compte ⌄ » hollow while empty, « [value badge] **Livret A** ⌄ » raised like a filled field once set, icon, name and ⌄ centred together, no small label and no ×, « Tous … » in its list clearing it (a phone's full-width rows of the « Filtres » page keep the tint, the name above and ×);
it is given its width (Opérations' « Compte »), so it keeps its place and size once set. **Lists of choices** (`OptionRow`): rounded tiles inset in their list;
the chosen one a solid raised tile of the primary colour (`glass-key`, like the header's buttons) with a white check, seen at a glance in both themes (#544, the owner's « B.
Bleu plein »). Check boxes and radios: `--card` with an inner edge, primary with `shadow-glass-primary` when on; switches and sliders: a hollow track, a white knob.
Storybook « Foundations / Champs en verre ».

Radii: `rounded-card` (1.1rem), `rounded-sheet` (1.4rem, a sheet's top corners), `rounded-control` (0.8rem, fields and buttons; icon buttons round).

**Buttons and selectors** (#506, the owner's « Voile »): solid buttons `glass-solid`; `secondary` (solid or outline) the glass fill; the other outlines a faint fill of their intent (primary and danger 8 %, others 15 %) with the label in its colour, never a border; ghost text only, the glass fill on hover; `iconOnly` round; pressed: down 1px, the shadow drops.
`Toggle` and chips (`CHIP_CLASS`, `SpendingTrend`) the glass fill, on tinted `primary/12`; `SegmentedControl` a glass track (`rounded-control`) with a raised `glass-well`-like thumb; outline `Badge` tinted like the outline buttons.
Labels ≥ 4.5:1 and the focus ring (`ring/85`) ≥ 3:1 on the page and on a card, light and dark (Storybook « Forms / Button / Glass »).

- **One blurred layer at a time**: only the chrome and floating panels blur; nothing inside a panel blurs again, cards, fields and buttons never do (cost on long lists, muddy glass on glass).
- **No lines**: no `border`, `border-b`, `ring-1` or `divide-y` between or around surfaces; depth comes from the shadows.
- **App chrome** (#505): the header (`AppHeader`), the month bar, the sidebar (column and phone sheet) and `NavTabs` (folder tabs like the month bar's) are one glass family with no line anywhere; on phones the header has no glass at all (the owner, 2026-12-11: the blur stays on the tab bar only): the page's own colour, opaque, no blur or shadow; it and the environment strip are `sticky top-0` and opaque (the strip has a solid colour under its gradient) because iOS 26's installed app otherwise lays a frosted blur over the status bar and the top ~105pt of the page: WebKit paints the status bar in the colour of a fixed or sticky, full-width, opaque element at the top centre instead (a `backdrop-filter` there gives the page's colour, and `theme-color` is never read; [ios-pwa-top-blur](https://github.com/rexdotsh/ios-pwa-top-blur)); from `md` up (#932) the header, the column and the frame around the page are one flat chrome surface, one layer (`ChromeSurface`), with no shadow or line between header and column: in its own shade (`--chrome-surface`, a step darker than the page in light, lighter in dark), in front; the page is a panel below it, flush right and bottom, one rounded corner at the top left (`rounded-tl-card`), a soft shadow falling into it from the chrome's edge (`--chrome-inset-shadow`, the owner's « 2 · Moyen », 2026-12-11); round buttons for the eye, « ⋮ » and a sub-page's « ‹ » white and raised in E (`CHROME_DISC`: `bg-card` + `shadow-glass-sm`, #1088), group titles and breadcrumb separators in `--glass-muted-foreground`.
  One frame on every page (the owner's « A · Bandeau fixe », #505): a month page starts with its toolbar (`MonthBarSlot`, the owner's « barre d'outils + état » then « piste 4 »), the top of the page above its title, scrolling with it, not part of the header.
  Flat since direction E (#1088, the owner's mockups of #1086): Bilans' « Mois · Année » is a segmented control (a `glass-bar` track, two equal halves, the current page a raised white thumb `glass-well`, the other flat in the text's colour;
  the review count a small badge at the top right of « Opérations » on a phone, beside it on a computer, the label always centred alone); the month has no bar at all (`PeriodBar`: ‹ · month · ›, the arrows light blue discs `bg-month-band` with a primary chevron, the month plain bold text opening the month picker, no calendar, no key, no field; a disabled arrow keeps its disc, faded).
  On a phone they are stacked, 44px high, the month whole (« Décembre 2026 ») and short (« Déc. 2026 ») only under 330px of container, without its state (too much room, the owner);
  on a computer they sit side by side (the tabs 15rem), 36px high with a 44px target, and between the month and › its state and a thin gauge (`PeriodBarStatus`, `lib/month-state.ts` from `GET /coverage` and the closed months: « Données jusqu'au 16 nov. · comparées au 1–16 oct. » in blue as far as the days known, « Mois complet » full green, « ✓ Clôturé le 3 oct. », « Aucune donnée importée » empty), which replaces the page's `PeriodNote` there.
- **Cards and lists** (#508, the owner's « A · Espace seul »): `Card` is a glass card (`bg-card` + sheen + `--glass-shadow-md`, spelled out so a page can still tint it with a `bg-*` class: a warning or danger card is a 5–7 % tint, never a coloured ring).
  Rows inside a card or a list are separated by space only (`space-y-*`), never by a line (a list on its own whose rows are buttons: `ROW_LIST`, a glass card; inside a card: `DIVIDED_LIST`; their rows `ROW_BUTTON`, rounded tiles on hover, `lib/row-list.ts`); an empty state on the page is a `glass-card`; a day or group heading is small muted text, not a grey band.
  A list inside a sheet sits on a tinted block (`bg-muted/40 rounded-control`).
  A chosen tile shows `ring-2 ring-primary` and a light primary tint.
  A floating bar on the page (bulk actions, the month close's bar, the rule offer) is a `glass-panel`.
  Dashed borders stay only where they mean « drop a file » or « add ».
- **Fallbacks**: without `backdrop-filter`, or with `prefers-reduced-transparency: reduce`, `--glass-chrome-alpha`, `--glass-panel-alpha` and `--glass-lens-alpha` turn 100 % and the blurs 0 (same colours, opaque).
  The environment is a thin strip above the header (`EnvironmentStrip`, `--env-strip` 1.5rem, the owner's « A · Ruban dégradé » of 2026-12-11, #932): the gradient and icon of the mark beside the name, a shade darker, white capitals « STAGING » (emerald) or « DÉVELOPPEMENT » (violet); header, column and the frame keep their usual look on every environment. The `env-banner` utility is no longer used by the shell; it makes `--glass-chrome` the opaque yellow and `--month-band` (the folder tab and the month's band, the app's light blue elsewhere) a pale yellow (#504, the owner's « A · jaune clair ») and maps `--glass-muted-foreground` and `--glass-fill` onto its dark text; the shadow stays.
  The PWA `theme-color` is unchanged.
- **Contrast** (worst case, measured over black, white, mid-grey and colours under the surface): on the chrome, `foreground` 12.9:1 and `glass-muted-foreground` 6.5:1 light / 7.9:1 dark; `muted-foreground` (3.7:1) and `destructive` (4.1:1) are not used on the chrome in light.
  On panels and cards, every text token is ≥ 4.5:1.
