import { useState } from 'react'
import { flagOf } from '@capi/shared/flags'
import type { FlagIconKey, IconTab } from '@capi/shared/flags'
import type { CategoryIcon } from '#/api/types.gen'
import { FlagGrid } from './FlagGrid'
import { IconPicker } from './IconPicker'
import { IconTabs } from './IconTabs'

export type EnvelopeIconKey = CategoryIcon | FlagIconKey

/** « Nouvelle enveloppe »: its icons, or the flags of a trip, in the page. */
export function IconOrFlagPicker({
  template,
  value,
  color,
  onChange,
}: {
  /** What the envelope is for: a trip starts on the flags. */
  template: { key: string } | null
  value: EnvelopeIconKey
  color: string
  onChange: (icon: EnvelopeIconKey) => void
}) {
  const [tab, setTab] = useState<IconTab>(
    flagOf(value) || template?.key === 'trip' ? 'flags' : 'icons',
  )
  return (
    <>
      <IconTabs value={tab} onChange={setTab} />
      {tab === 'flags' ? (
        <FlagGrid value={value} onChange={onChange} />
      ) : (
        <IconPicker
          label="Icône"
          value={value}
          color={color}
          onChange={onChange}
        />
      )}
    </>
  )
}
