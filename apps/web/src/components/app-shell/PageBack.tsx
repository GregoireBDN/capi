import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { cn } from '@capi/ui'
import { ChevronLeftIcon } from 'lucide-react'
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
 * a small « ‹ Comptes » in the primary colour right above the page's title,
 * on every width, like iOS's large titles (#957, the owner's « A · Lien
 * au-dessus »). It is the page's, never the header's: the header holds no
 * page content (#932). On an iPhone the thumb also has the edge swipe of
 * the installed app, the browser's history. A 44px target (`touch-hitbox`).
 */
export function PageBack({
  back,
  className,
}: {
  back: PageBackLink
  className?: string
}) {
  return (
    <Link
      {...linkProps(back)}
      className={cn(
        'text-primary touch-hitbox relative -ml-1 inline-flex items-center gap-0.5 rounded-lg pr-1 text-sm font-medium no-underline',
        className,
      )}
    >
      <ChevronLeftIcon aria-hidden className="size-[1.15em]" />
      {back.label}
    </Link>
  )
}
