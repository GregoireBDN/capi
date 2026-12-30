import { createPortal } from 'react-dom'
import { useId } from 'react'
import type { ReactNode, Ref } from 'react'
import {
  Button,
  CountPill,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  NotificationDot,
  Spinner,
  cn,
} from '@capi/ui'
import { EllipsisVerticalIcon } from 'lucide-react'
import { CHROME_DISC } from './chrome-disc'
import { PageBack, usePageLead } from './PageBack'
import { usePinnedHeader } from './pinned-header'
import type { PageBackLink } from './PageBack'
import {
  useInShell,
  usePageActionsSlot,
  useRegisteredPageActions,
  useSetPageTitleEndSlot,
} from './page-actions'
import type { PageAction } from './page-actions'
import { TrailingUnderProvider, useTrailingFit } from './trailing-fit'

interface PageHeaderProps {
  title: string
  description?: ReactNode
  /** Shown right after the title (e.g. an « Archivé » badge). */
  titleAddon?: ReactNode
  /**
   * The page's actions: the header's « ⋮ » menu (see `PageAction`). Actions tied to one section (the month
   * navigator, a card, a sticky bottom bar) stay in that section.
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
   * Once folded: the group of the page whose rows are passing under the
   * header, its name in small under the title and what ends its line
   * (Catégories, the owner's « Sous-titre », 2026-12-30,
   * `useStuckSection`). Nothing at the page's top.
   */
  group?: { name: string; end: ReactNode }
}

/**
 * Once the page has moved, the header is one small line: on a phone under
 * « Capi » (the owner, 2026-12-27: « le titre de la page en plus petit, en
 * dessous »), on a computer too (the owner, 2026-12-29: « ça prend un peu
 * beaucoup de place quand on scrolle »). `data-folded` is put on the header
 * by `usePinnedHeader`.
 */
// Each class whole: Tailwind reads them from this file's text.
const FOLDED = {
  // From md up it is part of the chrome (`globals.css`), so no fill nor fade.
  bar: 'group-data-[folded]/head:pb-1.5 md:group-data-[folded]/head:pt-1.5 md:group-data-[folded]/head:bg-transparent md:group-data-[folded]/head:after:hidden',
  // From md up the line is as tall as its tile, no more.
  line: 'md:group-data-[folded]/head:min-h-0',
  // The tile and « ‹ » shrink whole, and keep a finger's room: 44px,
  // over the title beside them and within the folded bar's height. A
  // round « ‹ » alone is small already: it shrinks less.
  lead: 'group-data-[folded]/head:relative group-data-[folded]/head:z-10 group-data-[folded]/head:[zoom:0.45] md:group-data-[folded]/head:[zoom:0.5] group-data-[folded]/head:[&>a]:relative group-data-[folded]/head:[&>a]:before:absolute group-data-[folded]/head:[&>a]:before:-inset-[24px] group-data-[folded]/head:[&>a.rounded-full]:[zoom:1.7] group-data-[folded]/head:[&>a.rounded-full]:before:-inset-[11px]',
  // The title, then what was under it at the end of the same line. No
  // `zoom` from md up: the month's picker is a popover placed on it.
  column:
    'group-data-[folded]/head:flex group-data-[folded]/head:items-center group-data-[folded]/head:justify-between group-data-[folded]/head:gap-3 max-md:group-data-[folded]/head:[zoom:0.72]',
  // With a group's name under the title: two lines, close together. On a
  // computer they take the bar's own padding, for the header to stay as
  // tall as the chrome's band around it (`--fold-band`).
  named:
    'group-data-[folded]/head:flex-col group-data-[folded]/head:items-start group-data-[folded]/head:justify-center group-data-[folded]/head:gap-0 group-data-[folded]/head:[&_h1]:leading-tight md:group-data-[folded]/head:-my-[0.22rem] md:group-data-[folded]/head:[&_h1]:text-base md:group-data-[folded]/head:[&_h1]:leading-[1.15]',
  row: 'group-data-[folded]/head:min-h-0 group-data-[folded]/head:min-w-0 group-data-[folded]/head:flex-nowrap',
  title:
    'group-data-[folded]/head:truncate group-data-[folded]/head:leading-snug md:group-data-[folded]/head:text-lg',
  // Their size changes at once: `fold-scrub.ts` measures it.
  keys: 'md:[&_button]:transition-colors max-md:group-data-[folded]/head:[zoom:0.55] md:group-data-[folded]/head:[&_button]:size-[1.5rem] md:group-data-[folded]/head:[&_button_svg]:size-[0.95rem]',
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

/** The lead's place; a parent shown beside the page needs none (#1643). */
function HeaderLead({
  phoneOnly = false,
  children,
}: {
  phoneOnly?: boolean
  children: ReactNode
}) {
  if (!children) return null
  return (
    // Moved from outside the part that is zoomed (`fold-scrub.ts`).
    <div
      data-head-part
      className={cn('relative z-10 shrink-0', phoneOnly && 'lg:hidden')}
    >
      <div className={cn('flex', FOLDED.lead)}>{children}</div>
    </div>
  )
}

function titleClass({
  back,
  leading,
  trailing,
  compactTitle,
}: Pick<
  PageHeaderProps,
  'back' | 'leading' | 'trailing' | 'compactTitle'
>): string {
  return cn(
    titleWrap(Boolean(back), Boolean(trailing)),
    compactTitle ? !back && 'line-clamp-2' : 'md:text-2xl',
    // Beside a logo that goes back (an account), two lines on the
    // narrowest phones rather than « Compte co… ».
    back &&
      leading &&
      'line-clamp-2 [overflow-wrap:anywhere] whitespace-normal',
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
}: {
  description: ReactNode
  under: ReactNode
  truncate: boolean
}) {
  if (!description && !under) return null
  return (
    <div
      data-head-part="hops"
      className={cn(under && 'flex items-center gap-2.5')}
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
 * The group passing under the folded header, under the title. Out of the
 * readers' way: the group's own title says it.
 */
function GroupName({ group }: Pick<PageHeaderProps, 'group'>) {
  if (!group) return null
  return (
    <p
      aria-hidden
      className="text-primary hidden w-full truncate text-sm leading-tight font-semibold group-data-[folded]/head:block md:text-xs md:leading-[1.15]"
    >
      {group.name}
    </p>
  )
}

/** What the group offers, at the end of the folded title's line. */
function GroupEnd({ group }: Pick<PageHeaderProps, 'group'>) {
  if (!group) return null
  return (
    <div className="hidden shrink-0 group-data-[folded]/head:block md:-my-2">
      {group.end}
    </div>
  )
}

/**
 * Title block shared by every page of the authenticated app. On phones the
 * title stays on one line (`text-xl` fits « Prévision fin de mois » at
 * 320px: keep new titles that short) and the description goes below in a
 * smaller size. The page's actions are the header's « ⋮ » menu on every
 * width (the owner's choice on #386, after trying them as icons and beside
 * the title): the same header everywhere, nothing beside the title. Outside
 * the shell (no header) they stay as buttons beside the title.
 */
export function PageHeader({
  title,
  description,
  titleAddon,
  actions = [],
  back: ownBack,
  compactTitle = false,
  leading: ownLeading,
  trailing,
  group,
}: PageHeaderProps) {
  const { back, leading } = usePageLead(ownBack, ownLeading)
  const inShell = useInShell()
  const slot = usePageActionsSlot()
  const setTitleEndSlot = useSetPageTitleEndSlot()
  // The page's own actions, then the « add » of its sections.
  const registered = useRegisteredPageActions()
  const menu = [...actions, ...registered].filter(
    (action, index, all) =>
      all.findIndex((other) => other.label === action.label) === index,
  )

  const lead = pageLead(back, leading)
  const fit = useTrailingFit(Boolean(trailing), title)
  const pinned = usePinnedHeader()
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
          // fade: folded, it is the bottom of a capsule of glass
          // (`globals.css`).
          'bg-background pointer-events-auto relative px-4 pt-2.5 sm:px-6 md:pt-5 md:pb-2',
          'max-md:after:hidden',
          'after:from-background after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-linear-to-b after:to-transparent',
          FOLDED.bar,
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div
            className={cn(
              'min-w-[min(100%,14rem)] flex-1',
              'md:min-h-14',
              FOLDED.line,
              lead ? 'flex items-center gap-2' : 'space-y-1',
            )}
          >
            {/* « ‹ » before the title, centred on the title and its subtitle
              together (#957, the owner's « D · Pastille »). */}
            <HeaderLead phoneOnly={back?.phoneOnly}>{lead}</HeaderLead>
            <div
              ref={fit.column}
              className={cn(
                'relative',
                lead && 'min-w-0 flex-1',
                FOLDED.column,
                group && FOLDED.named,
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
                    })}
                  >
                    {title}
                  </span>
                </TitleMeasure>
              )}
              {/* 44px high, so what a section puts at its end (#401) moves
                nothing when it arrives. */}
              <div
                ref={fit.row}
                className={cn(
                  'flex items-center gap-x-2 gap-y-1',
                  back ? 'flex-nowrap' : 'min-h-8 flex-wrap',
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
              />
              <GroupName group={group} />
            </div>
            <GroupEnd group={group} />
            {beside && (
              <div
                ref={fit.keys}
                data-head-part
                className={cn('flex shrink-0', FOLDED.keys)}
              >
                {beside}
              </div>
            )}
          </div>
          {inShell
            ? // They need JavaScript anyway: the menu appears once the header
              // has mounted.
              slot !== null &&
              menu.length > 0 &&
              createPortal(<PageActionsMenu actions={menu} />, slot)
            : actions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {actions.map((action) => (
                    <Button
                      key={action.label}
                      variant={action.primary ? 'primary' : 'secondary'}
                      outline={!action.primary}
                      iconStart={action.icon}
                      loading={action.loading}
                      disabled={action.disabled}
                      onClick={action.onSelect}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              )}
        </div>
      </div>
    </header>
  )
}

/**
 * The page's actions in the header: « ⋮ » named « Actions de la page »,
 * opening a menu of them, the main one first.
 */
function PageActionsMenu({ actions }: { actions: readonly PageAction[] }) {
  const ordered = [
    ...actions.filter((action) => action.primary),
    ...actions.filter((action) => !action.primary),
  ]
  const busy = actions.some((action) => action.loading)
  // Something waits behind an item (#393): a dot on the « ⋮ », seen
  // without opening the menu (its number is on the item), said to screen
  // readers after the button's name.
  const counted = actions.filter(
    (action) => action.count && action.count.value > 0,
  )
  const waiting = counted.length > 0
  const countId = useId()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          // A light filled disc, neither outlined nor tinted like a chosen
          // item, so its dot shows (#393, the owner); round like the
          // avatar and the month's arrows (#434); white and raised in E (#1088).
          iconOnly
          aria-label="Actions de la page"
          aria-describedby={waiting ? countId : undefined}
          title="Actions de la page"
          className={cn(
            CHROME_DISC,
            'rounded-full bg-clip-border [&_svg]:size-[20px]',
          )}
        >
          {busy ? <Spinner /> : <EllipsisVerticalIcon />}
          {waiting && (
            <NotificationDot
              data-testid="page-actions-count"
              labelId={countId}
              label={counted.map((action) => action.count?.label).join(', ')}
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      {/* As wide as its labels (not the icon trigger), within the screen. */}
      <DropdownMenuContent
        align="end"
        className="w-max max-w-(--radix-dropdown-menu-content-available-width)"
      >
        {ordered.map((action) => (
          <DropdownMenuItem
            key={action.label}
            disabled={action.disabled || action.loading}
            onSelect={action.onSelect}
          >
            {action.loading ? <Spinner /> : action.icon}
            {action.label}
            {action.count && action.count.value > 0 && (
              <CountPill
                value={action.count.value}
                label={action.count.label}
                className="ml-auto"
              />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
