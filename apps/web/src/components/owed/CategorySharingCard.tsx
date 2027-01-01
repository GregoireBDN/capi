import { SETTING_GROUP_CLASS, SettingSwitchRow } from '@capi/ui'
import { UserIcon } from 'lucide-react'
import type { Sharing } from '@capi/shared/category-sharing'
import { partsOf } from '@capi/shared/shares'
import { amountSlices, slicesLabel } from '@capi/shared/usual-share'
import { SliceBar } from '#/components/amount'
import { CONTACT_PART } from './ContactAvatar'

/**
 * An expense its category shares by itself (#1879): who pays what as a bar,
 * then « Juste pour moi », which leaves it out.
 */
export function CategorySharingCard({
  totalCents,
  sharing,
  onMine,
}: {
  /** The expense, positive. */
  totalCents: number
  sharing: Sharing
  onMine: (mine: boolean) => void
}) {
  const { share } = sharing
  const parts = partsOf(share, totalCents)
  const slices = amountSlices(
    totalCents,
    share.people.map((person, index) => ({
      name: person.name,
      amountCents: parts[index] ?? 0,
    })),
  )
  return (
    <div className={SETTING_GROUP_CLASS}>
      <div className="px-3 pt-1.5 pb-1">
        <SliceBar
          slices={slices}
          color="var(--primary)"
          oweColor={CONTACT_PART}
          label={slicesLabel(slices)}
        />
      </div>
      <SettingSwitchRow
        icon={UserIcon}
        color="var(--primary)"
        label="Juste pour moi"
        checked={sharing.by === 'mine'}
        onCheckedChange={onMine}
      />
    </div>
  )
}
