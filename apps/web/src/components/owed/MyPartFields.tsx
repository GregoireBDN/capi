import { UserIcon } from 'lucide-react'
import { useId } from 'react'
import { centsToInput } from '@capi/shared/amounts'
import { billSlices } from '@capi/shared/figure-bar'
import { formatBudgetAmount } from '@capi/shared/money'
import { pastTheBill } from '@capi/shared/my-part'
import { myPartCents } from '@capi/shared/shares'
import { BarError, BigAmountField, SliceBar } from '#/components/amount'
import { MoneyCard } from '#/components/sheets'
import { HowMany } from './HowMany'

/** Orange: what I owe (#484). */
const MINE = 'var(--chart-2)'

interface MyPartFieldsProps {
  billCents: number
  payerName: string
  /** How many share the bill, me included; null once my part is typed. */
  people: number | null
  onPeopleChange: (people: number | null) => void
  typed: string
  onTypedChange: (typed: string) => void
}

/**
 * « Ma part » of an expense someone else paid (#394, #1270, #1691): a money
 * card with my part as its big figure, typed over, and the bill cut into as
 * many slices as people; under it « On était combien ? ». Controlled: the
 * « + » flow (#398) keeps `people` (null once a part is typed; a number
 * touched shares equally again) and the text typed.
 */
export function MyPartFields({
  billCents,
  payerName,
  people,
  onPeopleChange,
  typed,
  onTypedChange,
}: MyPartFieldsProps) {
  const id = useId()
  const mine = myPartCents(billCents, people, typed)
  const shown = people === null ? typed : mine > 0 ? centsToInput(mine) : ''
  const over = mine > billCents
  return (
    <>
      <MoneyCard
        id={id}
        badge={{
          color: MINE,
          children: <UserIcon aria-hidden strokeWidth={1.9} />,
        }}
        name="Ma part"
      >
        <BigAmountField
          id={id}
          label="Ma part"
          value={shown}
          error={over}
          onValueChange={(next) => {
            onPeopleChange(null)
            onTypedChange(next)
          }}
        />
        {over ? (
          <BarError id={id}>{pastTheBill(billCents)}</BarError>
        ) : (
          <SliceBar
            slices={billSlices({
              billCents,
              mineCents: mine,
              people,
              me: 'Vous',
              payer: payerName,
            })}
            color={MINE}
            label={`Votre part, ${formatBudgetAmount(mine)} sur ${formatBudgetAmount(billCents)}`}
          />
        )}
      </MoneyCard>
      <HowMany value={people} onChange={onPeopleChange} />
    </>
  )
}
