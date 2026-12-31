import type { ReactNode } from 'react'
import { byAfter } from '@capi/shared/category-sharing'
import type { ContactDto } from '#/api/types.gen'
import { ShareFields } from '#/operations/SharePage'
import { Detour } from './Detour'
import type { Draft } from './draft'
import type { useEntry } from './use-add'

/**
 * « Partager », or « Partager autrement » in a category always shared
 * (#1879): nobody left there means « Juste pour moi ».
 */
export function OtherShare({
  entry: { cents, split },
  contacts,
  dock,
  onChange,
  onBack,
}: {
  entry: ReturnType<typeof useEntry>['entry']
  contacts: ContactDto[]
  dock: ReactNode
  onChange: (patch: Partial<Draft>) => void
  onBack: () => void
}) {
  return (
    <Detour
      title={split.usual ? 'Partager autrement' : 'Partager'}
      onBack={onBack}
      dock={dock}
    >
      <ShareFields
        totalCents={cents}
        draft={split.share}
        contacts={contacts}
        onChange={(share) =>
          onChange({ share, justForMe: byAfter(share, split.usual) === 'mine' })
        }
      />
    </Detour>
  )
}
