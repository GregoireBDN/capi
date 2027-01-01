import type { ReactNode, Ref } from 'react'
import { cn } from '@capi/ui'
import { HeadAmount, HeadField, HeadWords } from './HeadLine'
import { headLine, useLeaving } from './head-line'
import { HeadMain } from './HeadMain'
import type { PageMain } from './HeadMain'
import { PageBack, usePageLead } from './PageBack'
import { usePinnedHeader } from './pinned-header'
import type { PageBackLink } from './PageBack'
import { useSetPageTitleEndSlot } from './page-actions'
import type { PageAction } from './page-actions'
import { PageEndActions } from './PageEndActions'
import { TrailingUnderProvider, useTrailingFit } from './trailing-fit'

interface PageHeaderProps {
  title: string
  description?: ReactNode
  /** On a computer, it goes as the header folds (the dashboard's weekday). */
  descriptionAtRest?: boolean
  /** Shown right after the title (e.g. an « Archivé » badge). */
  titleAddon?: ReactNode
  /** Its main action: a round key at the end of the title's line. */
  main?: PageMain
  /**
   * What the page does now and then: wide keys at its very end (#1541). An
   * action on a section is in it.
   */
  actions?: readonly PageAction[]
  /**
   * The page a sub-page goes back to (an account → « Épargne »): « ‹ Épargne »
   * a round « ‹ » before the title (`PageBack`, #957). The settings screens get
   * « Réglages » from their layout (`DefaultPageBack`).
   */
  back?: PageBackLink
  /**
   * A name of the owner's own, as long as he typed it (an account): `text-xl`
   * on every width, two lines at most, the rest cut with … (#404).
   */
  compactTitle?: boolean
  /**
   * A picture before the title, centred on the title and its subtitle like
   * « ‹ » (the dashboard's calendar page, the owner's « D1 · Calendrier »).
   * With `back`, the picture becomes the way back (an account's logo with
   * its « ‹ »).
   */
  leading?: ReactNode
  /**
   * At the end of the title's row, centred like `leading` (Budget's month
   * keys, the owner's « C · Titre et mois ensemble »), with `leading`.
   * When the title would no longer keep one line beside it, it goes under
   * the title, after the description, drawn small (#1206).
   */
  trailing?: ReactNode
  /**
   * One group at a time under tabs (Catégories, the owner's « Onglets »,
   * 2026-12-31): the tabs and what ends the title's line stay in the
   * header, folded or not. Another group `shown` starts at its top.
   */
  group?: { shown: string; tabs: ReactNode; end: ReactNode }
  /**
   * A picture of the page's own search field (the dashboard's « Demander à
   * Capi »), which a phone's folded header turns into its magnifier once the
   * field, marked `data-head-joins`, touches it (`field-flight.ts`). No
   * figure goes beside the title then.
   */
  field?: ReactNode
  /**
   * The page's figure never joins a phone's folded header: an account's (the
   * owner, 2027-01-01, « pas besoin du montant »).
   */
  noFigure?: boolean
}

/**
 * Once the page has moved, the header is one small line on a computer (the
 * owner, 2026-12-29: « ça prend un peu beaucoup de place quand on
 * scrolle »). `data-folded` is put on the header by `usePinnedHeader`. The
 * line of a phone, over « Capi » (« Le chiffre te suit », #1838), is in
 * `globals.css`: it is drawn with the app's header.
 */
// Each class whole: Tailwind reads them from this file's text.
const FOLDED = {
  // Part of the chrome (`globals.css`), so no fill nor fade.
  bar: 'md:group-data-[folded]/head:pt-1.5 md:group-data-[folded]/head:pb-1.5 md:group-data-[folded]/head:bg-transparent md:group-data-[folded]/head:after:hidden',
  // As tall as its tile, no more.
  line: 'md:group-data-[folded]/head:min-h-0',
  // The tile and « ‹ » shrink whole, and keep a finger's room: 44px,
  // over the title beside them and within the folded bar's height. A
  // round « ‹ » alone is small already: it shrinks less.
  lead: 'group-data-[folded]/head:relative group-data-[folded]/head:z-10 md:group-data-[folded]/head:[zoom:0.5] max-md:group-data-[folded]/head:[zoom:0.53] max-[360px]:group-data-[folded]/head:[zoom:0.64] group-data-[folded]/head:[&>a]:relative group-data-[folded]/head:[&>a]:before:absolute max-md:group-data-[folded]/head:[&>a]:before:-inset-[16px] max-[360px]:group-data-[folded]/head:[&>a]:before:-inset-[13px] max-md:group-data-[folded]/head:[&>a.rounded-full]:before:-inset-[10px] md:group-data-[folded]/head:[&>a]:before:-inset-[24px] group-data-[folded]/head:[&>a.rounded-full]:[zoom:1.7] md:group-data-[folded]/head:[&>a.rounded-full]:before:-inset-[11px]',
  // The title, then what was under it at the end of the same line. No
  // `zoom`: its text stays sharp.
  column:
    'md:group-data-[folded]/head:flex md:group-data-[folded]/head:items-center md:group-data-[folded]/head:justify-between md:group-data-[folded]/head:gap-3',
  row: 'group-data-[folded]/head:min-h-0 group-data-[folded]/head:min-w-0 group-data-[folded]/head:flex-nowrap',
  title:
    'md:group-data-[folded]/head:truncate md:group-data-[folded]/head:text-lg md:group-data-[folded]/head:leading-snug',
  // Their size changes at once: `fold-scrub.ts` measures it.
  keys: 'md:[&_button]:transition-colors md:group-data-[folded]/head:[&_button]:size-[1.5rem] md:group-data-[folded]/head:[&_button_svg]:size-[0.95rem]',
}

/**
 * How the title wraps: beside « ‹ » one line cut with …, beside trailing
 * keys one line whole, else on as many lines as it needs.
 */
function titleWrap(back: boolean, trailing: boolean): string {
  if (back) return 'truncate leading-tight'
  // Beside the keys on the narrowest phones, a step smaller: « Opérations »
  // fits at 320px (E, 2026-12-15).
  return trailing
    ? 'whitespace-nowrap max-[360px]:text-[1.05rem]'
    : 'break-words'
}

/** « ‹ », then the page's picture (an account's logo), or either alone. */
function pageLead(back: PageBackLink | undefined, leading: ReactNode) {
  if (!back) return leading
  // With a picture (an account's logo), the picture is the way back: one
  // key instead of two (the owner, 2026-12-18).
  return <PageBack back={back} tile={leading} />
}

/** The lead's place. */
function HeaderLead({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    // Moved from outside the part that is zoomed (`fold-scrub.ts`).
    <div data-head-part className="relative z-10 shrink-0">
      <div className={cn('flex', FOLDED.lead)}>{children}</div>
    </div>
  )
}

function titleClass({
  back,
  leading,
  trailing,
  compactTitle,
  main,
  title,
}: Pick<
  PageHeaderProps,
  'back' | 'leading' | 'trailing' | 'compactTitle' | 'main' | 'title'
>): string {
  return cn(
    titleWrap(Boolean(back), Boolean(trailing)),
    // The line under it as close with a picture as with one that goes
    // back: the month at one place on every page (#1542).
    leading && 'leading-tight',
    compactTitle ? !back && 'line-clamp-2' : 'md:text-2xl',
    // Beside a logo that goes back (an account), two lines on the
    // narrowest phones rather than « Compte co… ».
    back &&
      leading &&
      'line-clamp-2 [overflow-wrap:anywhere] whitespace-normal',
    // Beside the round key, a phone keeps « Remboursements » on one line.
    main && title.length > 12 && 'max-md:text-[min(1.2rem,9.3vw_-_11px)]',
    // A tile that goes back beside ‹ › (Répartition): a step smaller on
    // the narrowest phones so the title keeps one line.
    back && leading && trailing && 'max-[360px]:text-[0.95rem]',
  )
}

/**
 * The title on one line, unseen: how wide it wants to be beside the keys
 * (`useTrailingFit`).
 */
function TitleMeasure({
  ref,
  children,
}: {
  ref: Ref<HTMLSpanElement>
  children: ReactNode
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden"
    >
      <span
        ref={ref}
        className="block w-max max-w-none text-xl font-semibold tracking-tight whitespace-nowrap [&>span]:block [&>span]:w-max [&>span]:whitespace-nowrap"
      >
        {children}
      </span>
    </div>
  )
}

/** The subtitle, then the keys when they went under the title (#1206). */
function HeaderDescription({
  description,
  under,
  truncate,
  atRest,
}: {
  description: ReactNode
  under: ReactNode
  truncate: boolean
  atRest: boolean
}) {
  if (!description && !under) return null
  return (
    <div
      data-head-part="hops"
      className={cn(
        'text-sm leading-snug',
        under && 'flex items-center gap-2.5',
        atRest && 'md:group-data-[folded]/head:hidden',
      )}
    >
      {description && (
        <p
          className={cn(
            // One look on every page and width, the dashboard's weekday
            // (the owner, 2026-12-24).
            'text-primary text-sm font-semibold',
            // A text is cut; a control (the month picker) keeps its 44px
            // touch area past the line.
            truncate &&
              (typeof description === 'string'
                ? 'truncate leading-snug'
                : 'leading-snug'),
            under && 'min-w-0',
          )}
        >
          {description}
        </p>
      )}
      {under && <TrailingUnderProvider value>{under}</TrailingUnderProvider>}
    </div>
  )
}

/**
 * The group's tabs, in the header on every width (the owner, 2026-12-31:
 * « qu'elle soit intégrée même au header »): a line of their own right under
 * the title (`globals.css`), folded or not.
 */
function GroupTabs({ group }: Pick<PageHeaderProps, 'group'>) {
  if (!group) return null
  return (
    <div
      data-head-part
      data-head-tabs
      // The narrowest phones: a step smaller, the three names whole.
      className="max-[360px]:[&_button]:text-[0.8rem]"
    >
      {group.tabs}
    </div>
  )
}

/** What the group offers, at the end of the title's line, folded or not. */
function GroupEnd({ group }: Pick<PageHeaderProps, 'group'>) {
  if (!group) return null
  return (
    <div data-head-part data-head-add className="ml-auto shrink-0 md:-my-2">
      {group.end}
    </div>
  )
}

/**
 * Title block shared by every page of the authenticated app. On phones the
 * title stays on one line (`text-xl` fits « Prévision fin de mois » at
 * 320px: keep new titles that short) and the description goes below in a
 * smaller size. Its main action is a round key beside it, its rare
 * actions are at the page's end (the owner, 2027-01-01, #1541).
 */
export function PageHeader({
  title,
  description,
  descriptionAtRest = false,
  titleAddon,
  main,
  actions = [],
  back: ownBack,
  compactTitle = false,
  leading: ownLeading,
  trailing,
  group,
  field,
  noFigure,
}: PageHeaderProps) {
  const { back, leading } = usePageLead(ownBack, ownLeading)
  const setTitleEndSlot = useSetPageTitleEndSlot()
  const lead = pageLead(back, leading)
  const fit = useTrailingFit(Boolean(trailing), title)
  const pinned = usePinnedHeader(group?.shown)
  const line = headLine({
    figure: pinned.figure,
    description,
    field: Boolean(field),
    group: Boolean(group),
    noFigure,
    main: Boolean(main) && !main?.computerOnly,
  })
  const amount = useLeaving(line.value)
  const beside = fit.under ? undefined : trailing
  return (
    // On a computer the same room under the header on every page, whatever
    // the page puts between its own sections, and the same height with or
    // without a line under the title: every page starts at the same place.
    // It stays in sight while the page scrolls (the owner, 2026-12-27), as
    // in the phone app: stuck to the top of the scrolling area, across the
    // page's whole width, and the rows fade as they pass under it, no line.
    <header
      ref={pinned.header}
      data-page-header
      {...line.marks}
      className={cn(
        // On a phone that top is under `AppHeader`: the scrolling area
        // reaches behind it with as much padding, which a sticky element
        // stays out of.
        'group/head pointer-events-none sticky top-0 z-10 -mx-4 sm:-mx-6',
        // The page's own room above its title is the header's now, and
        // the room it adds under itself is taken back.
        '-mt-2.5 md:-mt-5 md:mb-4',
      )}
    >
      <div
        ref={pinned.bar}
        data-page-header-bar
        className={cn(
          // On a phone no room under it at rest: a page's first line sits
          // right under the title (Budget's « Reste à dépenser »), and no
          // fade: folded, it has a ground of its own (`globals.css`).
          'bg-background pointer-events-auto relative px-4 pt-2.5 sm:px-6 md:pt-5 md:pb-2',
          'max-md:after:hidden',
          'after:from-background after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-linear-to-b after:to-transparent',
          FOLDED.bar,
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div
            data-head-line
            className={cn(
              'min-w-[min(100%,14rem)] flex-1',
              'md:min-h-14',
              FOLDED.line,
              lead ? 'flex items-center gap-2' : 'space-y-1',
            )}
          >
            {/* « ‹ » before the title, centred on the title and its subtitle
              together (#957, the owner's « D · Pastille »). */}
            <HeaderLead>{lead}</HeaderLead>
            <div
              ref={fit.column}
              data-head-column
              className={cn(
                'relative',
                lead && 'min-w-0 flex-1',
                FOLDED.column,
              )}
            >
              {trailing && (
                <TitleMeasure ref={fit.measure}>
                  <span
                    className={titleClass({
                      back,
                      leading,
                      trailing,
                      compactTitle,
                      title,
                    })}
                  >
                    {title}
                  </span>
                </TitleMeasure>
              )}
              {/* Without a picture, 44px high: what a section puts at its end
                (#401) moves nothing when it arrives. */}
              <div
                ref={fit.row}
                data-head-row
                className={cn(
                  'flex items-center gap-x-2 gap-y-1',
                  back ? 'flex-nowrap' : 'flex-wrap',
                  !lead && 'min-h-8',
                  FOLDED.row,
                )}
              >
                <h1
                  data-head-part
                  title={compactTitle || back ? title : undefined}
                  className={cn(
                    'min-w-0 text-xl font-semibold tracking-tight',
                    FOLDED.title,
                    // Beside the « ‹ »: one line, cut with … (the full name
                    // is in the page's settings), the subtitle right under.
                    titleClass({
                      back,
                      leading,
                      trailing: beside,
                      compactTitle,
                      main,
                      title,
                    }),
                  )}
                >
                  {title}
                </h1>
                {titleAddon}
                {/* The month's status, « Filtres » on phones (`MonthToolbar`,
                  `MonthReview`): at the end of the row, below the title
                  when both don't fit. */}
                <div
                  ref={setTitleEndSlot}
                  data-page-title-end
                  className="ml-auto flex shrink-0 items-center gap-2 empty:hidden"
                />
              </div>
              <HeaderDescription
                description={description}
                under={fit.under ? trailing : undefined}
                truncate={Boolean(back)}
                atRest={descriptionAtRest}
              />
              <HeadWords words={line.words} />
            </div>
            <GroupTabs group={group} />
            <GroupEnd group={group} />
            <HeadMain main={main} />
            {beside && (
              <div
                ref={fit.keys}
                data-head-part
                data-head-keys
                className={cn('flex shrink-0', FOLDED.keys)}
              >
                {beside}
              </div>
            )}
            <HeadAmount value={amount} />
          </div>
        </div>
      </div>
      <HeadField>{field}</HeadField>
      <PageEndActions actions={actions} />
    </header>
  )
}
