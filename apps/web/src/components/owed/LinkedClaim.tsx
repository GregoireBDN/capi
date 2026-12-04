import { Button, Field, FieldLabel, Input, Textarea, cn } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CheckCheckIcon,
  CheckIcon,
  ClockIcon,
  MessageCircleIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { ReceivableDto, SharedClaimInfoDto } from '#/api/types.gen'
import { OWE_TONE, OWED_TONE } from './DebtArrows'
import {
  afterOwedChanged,
  agreeClaim,
  disputeClaim,
  owedErrorMessage,
  setSharedTitle,
} from './queries'

/**
 * Where a shared item stands with the linked person (#561, the owner's
 * « A · Dans la liste »): « envoyé » until they answer, then « vu » or
 * « contesté »; on the side that owes, « Nouveau » until answered.
 */
export function SharedState({
  shared,
  className,
}: {
  shared: SharedClaimInfoDto
  className?: string
}) {
  const base = cn('inline-flex items-center gap-1 text-xs', className)
  if (shared.removed)
    return <span className={cn(base, 'text-muted-foreground')}>retiré</span>
  if (shared.state === 'accepted')
    return (
      <span className={cn(base, OWED_TONE)}>
        <CheckCheckIcon aria-hidden className="size-3.5" />
        {shared.notedBy === 'me' ? 'vu' : 'd’accord'}
      </span>
    )
  if (shared.state === 'disputed')
    return (
      <span className={cn(base, OWE_TONE)}>
        <MessageCircleIcon aria-hidden className="size-3.5" />
        contesté
      </span>
    )
  return shared.notedBy === 'me' ? (
    <span className={cn(base, 'text-muted-foreground')}>
      <ClockIcon aria-hidden className="size-3.5" />
      envoyé
    </span>
  ) : null
}

/** « Nouveau »: noted by the other, not answered yet. */
export function isNewForMe(item: ReceivableDto): boolean {
  return (
    item.shared?.notedBy === 'them' &&
    item.shared.state === 'new' &&
    !item.shared.removed
  )
}

/**
 * The shared part of an item's sheet. Noted by the other: « D’accord » or
 * « Contester » (with a word for them). Noted by the owner: their answer,
 * and the title they read, which the owner can change.
 */
export function SharedPanel({
  item,
  onDispute,
  onDone,
}: {
  item: ReceivableDto
  onDispute: () => void
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const shared = item.shared!
  const [title, setTitle] = useState(shared.title)
  const agree = useMutation({
    mutationFn: () => agreeClaim(item.id),
    onSuccess: async () => {
      onDone()
      await afterOwedChanged(queryClient)
      toast.success(`${shared.otherName} verra que vous êtes d’accord`)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const rename = useMutation({
    mutationFn: () => setSharedTitle(item.id, title.trim()),
    onSuccess: async () => {
      await afterOwedChanged(queryClient)
      toast.success('Titre changé')
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  if (shared.notedBy === 'them') {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground text-xs">
          Noté par {shared.otherName}
          {shared.removed ? ' · retiré depuis' : ''}
        </p>
        {shared.state === 'disputed' && shared.disputeNote && (
          <p className="text-xs">
            Vous avez contesté : « {shared.disputeNote} »
          </p>
        )}
        {!shared.removed && shared.state !== 'accepted' && (
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              iconStart={<MessageCircleIcon />}
              onClick={onDispute}
            >
              Contester
            </Button>
            <Button
              type="button"
              iconStart={<CheckIcon />}
              loading={agree.isPending}
              onClick={() => agree.mutate()}
            >
              D’accord
            </Button>
          </div>
        )}
        {shared.state === 'accepted' && <SharedState shared={shared} />}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-x-2 text-xs">
        <span className="text-muted-foreground">
          Partagé avec {shared.otherName}
        </span>
        <SharedState shared={shared} />
      </p>
      {shared.state === 'disputed' && shared.disputeNote && (
        <p className="text-xs">« {shared.disputeNote} »</p>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (title.trim() !== '' && title.trim() !== shared.title)
            rename.mutate()
        }}
      >
        <Field className="min-w-0 flex-1">
          <FieldLabel htmlFor={`shared-title-${item.id}`}>
            Ce que {shared.otherName} lit
          </FieldLabel>
          <Input
            id={`shared-title-${item.id}`}
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Button
          type="submit"
          variant="secondary"
          disabled={title.trim() === '' || title.trim() === shared.title}
          loading={rename.isPending}
        >
          OK
        </Button>
      </form>
    </div>
  )
}

/** « Contester »: a word for the one who noted it. */
export function DisputeForm({
  item,
  onDone,
}: {
  item: ReceivableDto
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const shared = item.shared!
  const [note, setNote] = useState(shared.disputeNote ?? '')
  const dispute = useMutation({
    mutationFn: () => disputeClaim(item.id, note.trim()),
    onSuccess: async () => {
      onDone()
      await afterOwedChanged(queryClient)
      toast.success(`Envoyé à ${shared.otherName}`)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (note.trim() !== '') dispute.mutate()
      }}
    >
      <Field>
        <FieldLabel htmlFor={`dispute-${item.id}`}>
          Un mot pour {shared.otherName}
        </FieldLabel>
        <Textarea
          id={`dispute-${item.id}`}
          value={note}
          maxLength={300}
          rows={3}
          autoFocus
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <Button
        type="submit"
        className="w-full"
        iconStart={<MessageCircleIcon />}
        disabled={note.trim() === ''}
        loading={dispute.isPending}
      >
        Envoyer à {shared.otherName}
      </Button>
    </form>
  )
}
