import { Sheet, SheetBar, SheetContent } from '@capi/ui'
import { useMemo, useState } from 'react'
import type { ContactOwedDto, ExpectedRepaymentDto } from '#/api/types.gen'
import { StartPicker } from './RefundStart'
import {
  periodOf,
  RecapPreview,
  ShareFilesButton,
  useRecapFiles,
} from './TransferShare'
import { defaultFrom, startChoices, transferRecap } from './transfer-recap'

/**
 * « Envoyer à Camille » (#1213, the owner, 2026-12-19: « on va
 * sélectionner une date qui va nous permettre de générer une image »): a
 * step of its own, from the bottom, over the refund. The picture as it
 * will be sent, the whole history first (no modes: « c'est trop bizarre
 * les modes »), then every shared expense: a tap starts the picture there,
 * a second tap goes back to everything. The total never changes.
 */
export function SendSheet({
  open,
  onOpenChange,
  name,
  detail,
  charges,
  ticks,
  month,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  detail: ContactOwedDto
  charges: readonly ExpectedRepaymentDto[]
  ticks: ReadonlySet<string>
  /** `YYYY-MM`, the current month in Paris. */
  month: string
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetBar title={`Envoyer à ${name}`} />
        {open && (
          <SendBody
            name={name}
            detail={detail}
            charges={charges}
            ticks={ticks}
            month={month}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function SendBody({
  name,
  detail,
  charges,
  ticks,
  month,
}: {
  name: string
  detail: ContactOwedDto
  charges: readonly ExpectedRepaymentDto[]
  ticks: ReadonlySet<string>
  month: string
}) {
  const oldest = defaultFrom(detail)
  const choices = useMemo(() => startChoices(detail), [detail])
  // The whole history by default (the owner, 2026-12-19: « juste avoir
  // toute l'historique de nos dépenses »); a tap on an expense starts there.
  const [day, setDay] = useState<string | null>(null)
  const from = day ?? oldest ?? `${month}-01`
  const recap = useMemo(
    () => transferRecap(detail, charges, { ticks, from }),
    [detail, charges, ticks, from],
  )
  const period = periodOf(from)
  const picture = useMemo(
    () => ({ recap, name, period }),
    [recap, name, period],
  )
  const files = useRecapFiles(picture)
  return (
    <div className="max-h-[80svh] space-y-4 overflow-y-auto px-4 pb-2">
      <RecapPreview files={files} />
      <ShareFilesButton files={files} />
      <StartPicker
        from={day}
        choices={choices}
        onChoose={(next) => setDay(next === day ? null : next)}
      />
    </div>
  )
}
