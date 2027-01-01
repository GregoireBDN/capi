import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { itemsSharedWith, sharedWith } from '@capi/shared/usual-share'
import { CategoryAvatar } from '#/components/categories'
import { categorySharesQuery } from '#/components/owed'
import {
  markColor,
  SubscriptionMark,
  useRecurringList,
} from '#/components/subscriptions'

/** The discs drawn before « +2 »; only the first on a very narrow phone. */
const SHOWN = 3

/**
 * What is always shared with someone, as its discs: the categories, then the
 * subscriptions. Never one « 60-40 » for all (the owner, 2027-01-01: « c'est
 * bizarre alors qu'il n'y a qu'un élément qui est en 60-40 »): each has its
 * own part, on their page.
 */
export function SharedMarks({ contactId }: { contactId: string }) {
  const shares = useQuery(categorySharesQuery)
  const items = useRecurringList()
  const marks: { id: string; name: string; disc: ReactNode }[] = [
    ...sharedWith(shares.data ?? [], contactId).map(({ category }) => ({
      id: category.id,
      name: category.name,
      disc: <CategoryAvatar category={category} className="size-full" />,
    })),
    ...itemsSharedWith(items.data ?? [], contactId).map(({ item }) => ({
      id: item.id,
      name: item.name,
      disc: (
        <SubscriptionMark
          name={item.name}
          icon={item.icon}
          color={markColor(item)}
        />
      ),
    })),
  ]
  if (marks.length === 0) return null
  return (
    <span
      role="img"
      aria-label={marks.map(({ name }) => name).join(', ')}
      className="flex shrink-0 items-center"
    >
      {marks.slice(0, SHOWN).map(({ id, disc }) => (
        <span
          key={id}
          className="bg-card -ml-1.5 grid size-[36px] place-items-center rounded-full p-[2px] first:ml-0 max-[359px]:not-first:hidden [&>*]:size-full!"
        >
          {disc}
        </span>
      ))}
      <MoreMarks count={marks.length - SHOWN} className="max-[359px]:hidden" />
      <MoreMarks count={marks.length - 1} className="min-[360px]:hidden" />
    </span>
  )
}

/** « +2 »: what the discs leave out. */
function MoreMarks({ count, className }: { count: number; className: string }) {
  if (count <= 0) return null
  return (
    <span
      className={cn(
        'text-muted-foreground pl-1.5 text-sm font-semibold tabular-nums',
        className,
      )}
    >
      +{count}
    </span>
  )
}
