import { Textarea } from '@capi/ui'
import { CheckIcon, RotateCwIcon } from 'lucide-react'
import type { MonthCloseDto } from '#/api/types.gen'
import { NOTE_MAX_LENGTH } from '@capi/shared/month-review'
import { ActionPill, SectionTitle } from '#/components/shared'
import { useMonthNote } from './month-note'
import type { NoteStatus } from './month-note'

const TITLE_ID = 'month-note-title'

/**
 * « Note » (#1283): the month's note written on the page, right above
 * « Clôturer », saved by itself. A closed month shows the note it was closed
 * with, or nothing.
 */
export function MonthNote({
  review,
  onSaved,
}: {
  review: MonthCloseDto
  onSaved: (review: MonthCloseDto) => void
}) {
  if (review.status === 'open')
    // One field per month: the draft of one never shows in another.
    return <NoteField key={review.month} review={review} onSaved={onSaved} />
  if (!review.notes) return null
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle id={TITLE_ID} title="Note" tight />
      <p className="card-surface rounded-card p-4 break-words whitespace-pre-line">
        {review.notes}
      </p>
    </section>
  )
}

function NoteField({
  review,
  onSaved,
}: {
  review: MonthCloseDto
  onSaved: (review: MonthCloseDto) => void
}) {
  const note = useMonthNote(review, onSaved)
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle
        id={TITLE_ID}
        title="Note"
        tight
        end={<SaveState status={note.status} onRetry={note.retry} />}
      />
      <Textarea
        aria-label="Note du mois"
        // White with the cards' shadow, like every field laid straight on
        // the page (the owner, 2026-12-29).
        className="rounded-card min-h-24 resize-none p-4 [--control-fill:var(--card)] [--field-shadow:var(--glass-shadow-sm)]"
        value={note.text}
        maxLength={NOTE_MAX_LENGTH}
        placeholder="Ce qui a marqué le mois…"
        onChange={(event) => note.type(event.target.value)}
        onBlur={note.leave}
      />
    </section>
  )
}

/** Saved, or not: level with the title, a tap tries again. */
function SaveState({
  status,
  onRetry,
}: {
  status: NoteStatus
  onRetry: () => void
}) {
  if (status === 'failed')
    return (
      <ActionPill icon={<RotateCwIcon />} label="Réessayer" onClick={onRetry} />
    )
  return (
    <span
      role="status"
      className="text-muted-foreground inline-flex items-center gap-1 text-xs"
    >
      {status === 'saving' && 'Enregistrement…'}
      {status === 'saved' && (
        <>
          <CheckIcon aria-hidden className="size-3.5" />
          Enregistrée
        </>
      )}
    </span>
  )
}
