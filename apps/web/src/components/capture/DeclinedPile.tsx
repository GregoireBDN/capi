import { doubtWords, foreignAmount, SOURCE_LABELS } from '@capi/shared/captures'
import type { DeclinedDoubt } from '@capi/shared/captures'
import { DECLINED_ANSWERS } from '@capi/shared/statement-preview'
import { IconDisc } from '@capi/ui'
import { useId } from 'react'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import {
  AnswerKeys,
  PILE_LINE,
  PileCard,
  PileWords,
  SectionTitle,
} from '#/components/shared'
import { SOURCE_ICONS } from './source-icons'

/** A captured payment maybe declined (#1865). */
type DoubtedLine = CaptureInboxLineDto & { doubt: DeclinedDoubt }

/**
 * « Peut-être refusés » (#1865), over the payments to file: one question at
 * a time, as a statement's « À décider ». « Garder » says it was paid, for
 * good; « Supprimer » deletes it. Nothing goes without an answer.
 */
export function DeclinedPile({
  lines,
  year,
  busy,
  onKeep,
  onDelete,
}: {
  lines: readonly DoubtedLine[]
  /** The current year: its days are written without it. */
  year: string
  busy: boolean
  onKeep: (line: CaptureInboxLineDto) => void
  onDelete: (line: CaptureInboxLineDto) => void
}) {
  const id = useId()
  if (lines.length === 0) return null
  const [line] = lines
  const Icon = SOURCE_ICONS[line.source]
  return (
    <section aria-labelledby={id}>
      <SectionTitle
        id={id}
        title="Peut-être refusés"
        end={
          <span className="text-muted-foreground font-semibold tabular-nums">
            {lines.length}
          </span>
        }
      />
      <PileCard count={lines.length}>
        <div key={line.id} className={PILE_LINE}>
          <IconDisc
            color="var(--primary)"
            tone="tint"
            size="lg"
            label={SOURCE_LABELS[line.source]}
          >
            <Icon />
          </IconDisc>
          <PileWords
            name={line.merchant}
            words={doubtWords(line, year)}
            cents={line.amountCents}
            figure={foreignAmount(line)}
          />
        </div>
        <AnswerKeys
          name={line.merchant}
          answers={DECLINED_ANSWERS}
          disabled={busy}
          onAnswer={(answer) =>
            answer === 'keep' ? onKeep(line) : onDelete(line)
          }
        />
      </PileCard>
    </section>
  )
}
