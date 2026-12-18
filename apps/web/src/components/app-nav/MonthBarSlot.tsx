import { useMatches } from '@tanstack/react-router'
import { useSetPageMonthSlot } from '#/components/app-shell'

/**
 * Where a month page's month goes (#401, the owner's « B. Barre du mois »,
 * then « barre d'outils + état », #505, flat in E, #1088): at the top of the page,
 * above its title, scrolling with it, not part of the header (the owner,
 * #505). `MonthNavigator` renders into it through a portal. A month
 * page's route declares `staticData.monthBar`, so the bar's room is kept
 * from the first render until its month is in (`data-month-placeholder`,
 * hidden by `globals.css` then): nothing moves on load. Bilans' « Mois ·
 * Année » tabs went (owner, 2026-12-18): a « 2026 › » button by the title.
 */
export function MonthBarSlot() {
  const setMonthSlot = useSetPageMonthSlot()
  const monthPage = useMatches({
    select: (matches) => matches.some((match) => match.staticData.monthBar),
  })
  return (
    <div
      data-month-bar={monthPage || undefined}
      // Shown on a month page only: once its month is in, or keeping its
      // room until then. Not part of the header (the owner, #505): the
      // toolbar's bar is the top of the page, above its title, and
      // scrolls with it.
      className="relative z-10 hidden shrink-0 has-[[data-month-placeholder]]:block has-[[data-page-month]:not(:empty)]:block"
    >
      {/* The month's toolbar (#505, the owner's « barre d'outils + état »,
          flat in E, #1088), as wide as the page's content: the page's tabs
          on their track, then ‹ · the month · › on the page, side by side
          on a computer (the month with its state), one under the other on
          a phone (without it: too much room, the owner). A gap tells
          « which page » from « which month », not a line. */}
      <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
        <div
          data-slot="month-toolbar-bar"
          // Side by side as long as the month keeps room for ‹ · month · ›
          // (12rem); under the tabs otherwise, as on a phone held sideways
          // beside the sidebar (844px, #684).
          className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3"
        >
          <div className="has-[[data-page-month]:empty]:not-has-[[data-month-placeholder]]:hidden md:min-w-[12rem] md:flex-1">
            <div
              ref={setMonthSlot}
              data-page-month
              className="@container flex h-[2rem] items-center empty:hidden md:h-[calc(2rem-8px)]"
            />
            {monthPage && (
              <div
                data-month-placeholder
                aria-hidden
                className="h-[2rem] md:h-[calc(2rem-8px)]"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
