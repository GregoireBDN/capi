import { currentMonth } from '@capi/shared/calendar'
import {
  comingLines,
  defaultTicks,
  startChoices,
  transferRecap,
} from '@capi/shared/transfer-recap'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import type { ContactOwedDto, PayAheadOptionsDto } from '#/api/types.gen'
import { contactOwedQuery, payAheadQuery } from '#/owed/queries'
import { useAct } from '#/settle/act'
import { AdvancePage } from '#/settle/AdvancePage'
import { RefundPage } from '#/settle/RefundPage'
import { SharePicture } from '#/settle/SharePicture'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * « Voir le remboursement » from a person's page (#1178, #1213), a half
 * panel: the thread of the periods (the total is on the page's card, the
 * same figure), then « Déjà viré ? » on a page of the same panel.
 */
export default function Refund() {
  const { contactId } = useLocalSearchParams<{ contactId: string }>()
  const detail = useQuery(contactOwedQuery(contactId))
  const options = useQuery(payAheadQuery(contactId))
  // As it opened: a change closes the panel, and what it shows stays.
  const [kept, setKept] = useState<Read | null>(null)
  const read =
    kept ??
    (detail.data && options.data
      ? { detail: detail.data, options: options.data }
      : null)
  if (read && !kept) setKept(read)
  if (read) return <Thread {...read} />
  const failed = detail.isError ? detail : options.isError ? options : null
  return (
    <Sheet>
      {failed && (
        <LoadError
          error={failed.error}
          busy={failed.isFetching}
          onRetry={() => void failed.refetch()}
        />
      )}
    </Sheet>
  )
}

interface Read {
  detail: ContactOwedDto
  options: PayAheadOptionsDto
}

function Thread({ detail, options }: Read) {
  const act = useAct()
  const month = currentMonth()
  const from = `${month}-01`
  const [step, setStep] = useState(0)
  const [ticks, setTicks] = useState<Set<string>>(() =>
    defaultTicks(comingLines(options.charges)),
  )
  const recap = useMemo(
    () => transferRecap(detail, options.charges, { ticks, from }),
    [detail, options.charges, ticks, from],
  )
  const { name } = detail.contact
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <RefundPage
          recap={recap}
          name={name}
          month={month}
          ticks={ticks}
          nothing={
            startChoices(detail).length === 0 && recap.coming.length === 0
          }
          canAdvance={options.moneyIn.length > 0 && recap.ticked.length > 0}
          onToggle={(key) =>
            setTicks((before) => {
              const next = new Set(before)
              if (!next.delete(key)) next.add(key)
              return next
            })
          }
          onAdvance={() => setStep(1)}
        >
          <SharePicture recap={recap} name={name} />
        </RefundPage>
        <AdvancePage
          name={name}
          ticked={recap.ticked}
          moneyIn={options.moneyIn}
          act={act}
          onBack={() => setStep(0)}
        />
      </PanelPages>
    </Sheet>
  )
}
