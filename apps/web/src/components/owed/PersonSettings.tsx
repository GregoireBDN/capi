import { CategoryIcon, ItemListRow, Switch } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { PieChartIcon, ZapIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ContactOwedDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import { LIST_BLOCK } from './PageSection'
import { usePayAhead } from './use-pay-ahead'

const ROW = 'min-h-[60px] rounded-2xl py-[5px]'

/**
 * What is set with someone, under « Les comptes » on their page, without a
 * figure (the owner's « Un total, une liste », 2027-01-01, on his « un
 * milliard de chiffres différents »): « Partage », what is always shared with
 * them as its marks, a tap away from its page; « Régler d’avance » once
 * something is shared with them each month, or while on.
 */
export function PersonSettings({
  data,
  sharedMarks,
}: {
  data: ContactOwedDto
  /** What is shared with them (`SharedMarks`, of `usual-share`). */
  sharedMarks: ReactNode
}) {
  const { contact } = data
  const ahead = usePayAhead(contact)
  const showAhead =
    contact.alwaysPayAhead ||
    data.sharedItems.some((item) => item.direction === 'debit')
  return (
    <ul aria-label="Réglages" className={LIST_BLOCK}>
      <ItemListRow
        asChild
        icon={
          <CategoryIcon
            icon={null}
            color="var(--primary)"
            fallback={PieChartIcon}
          />
        }
        iconClassName="bg-transparent"
        className={ROW}
        title="Partage"
        value={sharedMarks}
      >
        <Link
          to={ROUTES.settingsContact}
          params={{ contactId: contact.id }}
          search={{ from: 'owed' }}
        />
      </ItemListRow>
      {showAhead && (
        <ItemListRow
          asChild
          icon={
            <CategoryIcon
              icon={null}
              color="var(--chart-2)"
              fallback={ZapIcon}
            />
          }
          iconClassName="bg-transparent"
          className={`${ROW} [&>svg:last-child]:hidden`}
          title="Régler d’avance"
          value={<Switch aria-label="Régler d’avance" {...ahead} />}
        >
          <div />
        </ItemListRow>
      )}
    </ul>
  )
}
