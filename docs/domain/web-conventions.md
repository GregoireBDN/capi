# Web conventions and mobile layout

Split into three files by #627, so a thread loads only the part it changes. The headings below keep the old anchors, so older links still land.

The design system in short (tokens generated from `globals.css`, the look, the Do's and Don'ts) is [`DESIGN.md`](../../DESIGN.md) (#693); this file keeps the details and the owner's choices.

| File                                           | What it holds                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [`web-shell.md`](web-shell.md)                 | The authenticated layout, the header, the sidebar and navigation, page headers and actions, settings pages                                  |
| [`web-mobile-layout.md`](web-mobile-layout.md) | Month pages, amounts, dates, years as a calendar, single choices, the category picker, one-hand use, panels, empty states, the mobile audit |
| [`web-surfaces.md`](web-surfaces.md)           | The E look: utilities, fields, radii, buttons, chrome, cards and lists, fallbacks, contrast                                                 |

## Authenticated layout and app shell

Moved to [`web-shell.md`](web-shell.md#authenticated-layout-and-app-shell).

## Mobile layout conventions

Moved to [`web-mobile-layout.md`](web-mobile-layout.md#mobile-layout-conventions).

## Month keys beside or under the title (#1206)

A page whose month (or year) sits under its title has its ‹ › as `PageHeader`'s `trailing` (`MonthTitleKeys`, `YearTitleKeys`), the month as its `description` (`MonthTitleLabel`). The rule is the width's, not the page's (the owner, 2026-12-18): the keys stay big at the end of the title's row while the title keeps one line beside them, and go under the title, small (26px, touch area 44px) beside the month, as soon as both don't fit. `PageHeader` decides it (`app-shell/trailing-fit.tsx`: the title measured on one line against the room beside the keys); a page never picks the version itself, and there is no second component for it.

## Surfaces (formerly « Verre »)

Moved to [`web-surfaces.md`](web-surfaces.md#utilities).

## Centring to the pixel

The owner checks alignment to the pixel (#563): a count, an icon or a label in a fixed box is centred on its **ink**, not on its line box, within **0.5 CSS px**, measured on the rendered pixels.

- **Labels are centred on their capitals**: the text in a control sits in an element with `cap-trim` (`text-box: trim-both cap alphabetic`, in `@capi/ui/globals.css`), so the flex box centres the capitals the eye centres. `Button`, `Badge`, `Toggle`, `SegmentedControlItem` and `Kbd` wrap their plain-text children in one (`capText`, `lib/cap-text.tsx`); a caller passing its own element gives it `cap-trim`. A label cut with « … » takes `cap-trim-truncate`, never `truncate`: the trimmed box clips descenders and accents unless it clips sideways only. Without it Chromium, which rounds a font's ascent and descent to whole pixels, draws small text up to 1.6px high; Firefox, which has no `text-box`, falls back to the line box, centred within 0.01em for Instrument Sans.
- **A number alone in a disc** (`CountPill`, `NotificationCount`) uses proportional digits (a tabular « 1 » sits 0.5px right of its cell's centre; columns of numbers keep `tabular-nums`) and keeps its disc on whole pixels (`useWholePixel`, `hooks/use-whole-pixel.ts`, a margin of less than a pixel): browsers draw an HTML text's baseline on a whole pixel, so digits in a disc landing at y.5 sat half a pixel high or low depending on where the page put it (the owner saw it on the « 18 » of Mouvements' tab). A larger control's label keeps that half pixel. The check measures the discs at four fractions of a pixel.
- **Sizes in whole pixels**: Chromium draws a text's baseline on a whole CSS pixel, so a box or an icon of 23.1px moves its neighbour's text by up to 0.5px. A fixed box and the icon beside a label get whole-pixel sizes (the month bar's calendar is `1em`, 22px at the app's root).
- **An icon is centred on its drawing, not its grid**: one drawn off its 24px grid's middle is moved by that much, in percent of its own size, where it is used for its centre (`Checkbox`'s check, 0.5 of 24 high: `translate-y-[2.083%]`). An icon in a button takes the label's colour, never a lower opacity.
- **Checked automatically**: Storybook's « Foundations / Alignement » (`apps/ui-docs/src/foundations/alignment/`) renders every primitive that puts text or an icon in a fixed box, screenshots it with and without its ink (Vitest browser mode, 2×, light and dark) and fails above 0.5px; `pnpm --filter @capi/ui-docs test-storybook`. A new primitive of that kind gets a specimen there.

## List rows, discs and facts (#1101)

A list row is `ItemRow` of `@capi/ui` (disc, name on one line (`wrapTitle`: two, a setting or a category is never cut, #1543), one short line, amount, chevron; `meter` for a bar, `open` to fold out, `density="compact"` for a report's lines, `variant="card"` for a row that is its own card). A round badge is `IconDisc` (a monogram or an icon on a colour, its tint or the muted surface; `CategoryIcon`, `CategoryAvatar`, `SettingsIcon`, `StateDisc` draw on it). Label and value pairs are `FactList` (`rows` in a sheet, `tiles` for figures, `inline` in a row's short line). Never draw a local row, disc or fact again.

## Bars, legends and amounts (#1102)

A bar is `Meter` of `@capi/ui` (a value against its max in one colour, `coming` pale, `mark` for a landmark such as a budget's 80 %, `variant="backdrop"` for a fill behind a whole row); a bar cut into parts is `SplitBar` (parts, `total` for an empty rest, `marks`, `fill: 'pale'`); what is not over, still to come, held or free is **the same colour gone pale (35 %), never stripes** (the owner's « Couleur claire », 2026-12-29, #1726: `pale()` of `@capi/ui`, `barOpacity` of `@capi/shared/bars`, `PALE` in the app); its names and figures are `Legend` (a dot, a square, an arrow in or out, pale). An amount on its own is `Amount` (sign, colour, tabular figures, discreet mode; `formatAmount` for the same text inside a sentence). A budget's bar keeps its colour until it is over, then `chart-over` amber: no amber at 80 % (the owner, 2026-12-15). A budget's amount is what is left, never labelled « reste » on screen (the owner, 2026-12-18; `LeftAmount` says it to screen readers only), and an amount over its target is the amber « ↑ 12 € » `OverPill`, and its bar carries a `mark` where 80 % is spent (#1090; on a `backdrop`, whose fill is what is left, a short tick at 20 %). Never set a bar's width inline in `apps/web` again. A curve (`AreaChart`, `LineChart`) on a computer shows its scale and **no legend nor « Voir les données »** (the owner, 2026-12-27, #1507: the legends were never the same from one chart to the next, he prefers none; the bubble at the pointer names the series; `legendFigures` still exists for a chart that needs one). A chart's title (« Historique », « Évolution ») is a `SectionTitle` above its card, never inside it, and its periods are a `PillChoice` under the card on the left, as on the dashboard's « Patrimoine »; only the curve is in the card. That scale is on the right (the owner's « B · Axe à droite », 2026-12-27, #1507: « plus professionnel », the curve starts at the card's left edge under the big figure): fine dotted gridlines, the latest value of a one-curve chart tagged on the scale in the curve's colour with a dashed line across (the figure of the scale it would cover is left out), a wash fading out under the first curve only (a second curve is a line), a bubble where the pointer is. The app's own curve under a big figure (`TouchCurve` of `components/shared`: the dashboard's « Patrimoine », an account's balance) is that chart from 768px, 240px high with the months under it, the big figure still following the pointer; `scale={false}` keeps the bare curve (across the foot of Crypto's coloured card). On a phone it is a `TouchCurve` (the owner, 2026-12-18, #1091): no scale, no legend, no « Voir les données », nothing written on the curve; the finger shows the point, its head says what the figure is and the date on one muted line, then the figure and its gain since the start side by side, in whole euros, the other series (« Investi ») under the curve, never beside the figure. The discreet mode hides the figures, never the names.
