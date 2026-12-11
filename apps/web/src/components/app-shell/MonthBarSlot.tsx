import { cn } from '@capi/ui'
import { useMatches } from '@tanstack/react-router'
import { useSetPageMonthSlot } from './page-actions'
import { PatrimoineTabs } from '#/components/accounts/PatrimoineTabs'
import { ReviewTabs } from '#/components/month-close/ReviewTabs'
import { MovementsTabs } from '#/components/spending/MovementsTabs'
import { useModules } from '#/lib/modules'

/**
 * Where a month page's month goes (#401, the owner's « B. Barre du mois »,
 * then « barre d'outils + état », #505): white bars at the top of the page,
 * above its title, scrolling with it, not part of the header (the owner,
 * #505). `MonthNavigator` renders into it through a portal. A month
 * page's route declares `staticData.monthBar`, so the bar's room is kept
 * from the first render until its month is in (`data-month-placeholder`,
 * hidden by `globals.css` then): nothing moves on load. A page with two
 * tabs (`staticData.pageTabs`: Mouvements « Résumé · Opérations », #498;
 * Bilans « Mois · Année », #712;
 * Patrimoine « Comptes · Épargne », #713) has them first: before the month
 * in the same bar on a computer, a bar of their own above it on a phone
 * (#505); alone on a tab without a month (Comptes).
 */
export function MonthBarSlot() {
  const setMonthSlot = useSetPageMonthSlot()
  const monthPage = useMatches({
    select: (matches) => matches.some((match) => match.staticData.monthBar),
  })
  // The page's two tabs above its month (#498, #711), with the month in
  // the URL.
  const found = useMatches({
    select: (matches) => {
      const match = matches.find((m) => m.staticData.pageTabs)
      if (!match?.staticData.pageTabs) return null
      const search = match.search as { month?: unknown; year?: unknown }
      return {
        ...match.staticData.pageTabs,
        month: typeof search.month === 'string' ? search.month : undefined,
        // Bilans' year (#712), carried to the month and back.
        year: typeof search.year === 'number' ? search.year : undefined,
      }
    },
  })
  // Bilans' « Mois · Année » only while both modules are on (#982): one
  // tab alone is no choice.
  const isOn = useModules()
  const tabs =
    found?.page === 'reviews' && !(isOn('month-close') && isOn('year-review'))
      ? null
      : found
  return (
    <div
      data-month-bar={monthPage || undefined}
      // Shown on a month page only: once its month is in, or keeping its
      // room until then; and on a page with tabs (#711). Not part of the header (the owner, #505): the
      // toolbar's bars are the top of the page, above its title, and
      // scroll with it.
      className="relative z-10 hidden shrink-0 has-[[data-month-placeholder]]:block has-[[data-page-month]:not(:empty)]:block has-[[data-slot=page-tabs]]:block"
    >
      {/* The month's toolbar (#505, the owner's « barre d'outils + état »),
          as wide as the page's content: two white bars, the page's tabs then
          ‹ · the month · ›, side by side on a computer (the month with its
          state), one under the other on a phone (without it: too much room,
          the owner). A gap tells « which page » from « which month », not a
          line. */}
      <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
        <div
          data-slot="month-toolbar-bar"
          // Side by side as long as the month keeps room for ‹ · month · ›
          // (12rem); under the tabs otherwise, as on a phone held sideways
          // beside the sidebar (844px, #684).
          className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3"
        >
          {tabs && (
            <div className={cn(BAR, 'md:w-[15rem] md:shrink-0')}>
              {tabs.page === 'movements' ? (
                <MovementsTabs current={tabs.tab} month={tabs.month} />
              ) : tabs.page === 'reviews' ? (
                <ReviewTabs
                  current={tabs.tab}
                  month={tabs.month}
                  year={tabs.year}
                />
              ) : (
                <PatrimoineTabs current={tabs.tab} month={tabs.month} />
              )}
            </div>
          )}
          <div
            className={cn(
              BAR,
              'md:min-w-[12rem] md:flex-1',
              // No empty bar beside a tab without a month (Comptes, #711).
              'has-[[data-page-month]:empty]:not-has-[[data-month-placeholder]]:hidden',
            )}
          >
            <div
              ref={setMonthSlot}
              data-page-month
              className="@container flex h-[calc(2rem+4px)] items-center empty:hidden md:h-[calc(2rem-8px)]"
            />
            {monthPage && (
              <div
                data-month-placeholder
                aria-hidden
                className="h-[calc(2rem+4px)] md:h-[calc(2rem-8px)]"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** A white bar, slightly hollow (`glass-bar`), 56px high with its 48px keys on a phone, 44px with 36px
 * keys on a computer (the owner's « piste 4 », #505). */
const BAR = 'glass-bar rounded-full p-[4px]'
