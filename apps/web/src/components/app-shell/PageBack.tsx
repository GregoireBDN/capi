import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { cn } from '@capi/ui'
import { ChevronLeftIcon } from 'lucide-react'
import { CHROME_DISC } from './chrome-disc'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

/** Where a sub-page goes back to (`PageHeader`'s `back`). */
export interface PageBackLink {
  /** The parent page's name, e.g. « Comptes ». */
  label: string
  to: LinkProps['to']
  params?: LinkProps['params']
  search?: LinkProps['search']
}

/**
 * The way back of every page under a layout that has one (the settings
 * screens: « Réglages »), for its `PageHeader`s without a `back` of their own.
 */
const DefaultPageBackContext = createContext<PageBackLink | undefined>(
  undefined,
)

export function DefaultPageBack({
  back,
  children,
}: {
  back: PageBackLink | undefined
  children: ReactNode
}) {
  return (
    <DefaultPageBackContext.Provider value={back}>
      {children}
    </DefaultPageBackContext.Provider>
  )
}

export function useDefaultPageBack(): PageBackLink | undefined {
  return useContext(DefaultPageBackContext)
}

function linkProps(back: PageBackLink) {
  return { to: back.to, params: back.params, search: back.search } as LinkProps
}

/**
 * The way back from a sub-page, the one back link of the app (#293, #324):
 * a round white key « ‹ » (E, #1088) right before the page's title, the subtitle
 * aligned under the title (#957, the owner's « D · Pastille »): the same
 * round key as the header's eye and « ⋮ », named « Retour à Comptes ». It
 * is the page's, never the header's: the header holds no page content
 * (#932). On an iPhone the thumb also has the edge swipe of the installed
 * app, the browser's history. A 44px target (`touch-hitbox`).
 */
export function PageBack({
  back,
  tile,
  className,
}: {
  back: PageBackLink
  /**
   * The page's picture as the key, drawn with its own « ‹ » (an account's
   * logo, `AccountLogo` with `back`): no round key beside it.
   */
  tile?: ReactNode
  className?: string
}) {
  if (tile) {
    return (
      <Link
        {...linkProps(back)}
        aria-label={`Retour à ${back.label}`}
        title={back.label}
        className={cn(
          'focus-visible:ring-ring/50 shrink-0 rounded-2xl no-underline outline-none focus-visible:ring-[3px] active:scale-[0.97]',
          className,
        )}
      >
        {tile}
      </Link>
    )
  }
  return (
    <Link
      {...linkProps(back)}
      aria-label={`Retour à ${back.label}`}
      title={back.label}
      className={cn(
        CHROME_DISC,
        'text-primary flex shrink-0 items-center justify-center rounded-full no-underline',
        className,
      )}
    >
      <ChevronLeftIcon aria-hidden className="size-[22px]" />
    </Link>
  )
}
