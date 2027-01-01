import { handTitle, handTitleErrors, handTitleStart } from '@capi/shared/titles'
import type { Title } from '@capi/shared/titles'
import { Button, FieldError, Input, Label } from '@capi/ui'
import { useId, useState } from 'react'
import { StepTitle } from './parts'

/**
 * A share or a fund no list knows (#1955), typed by hand: its name and the
 * code its bank or broker shows beside it.
 */
export function HandTitleStep({
  start,
  onNext,
  onBack,
}: {
  /** What was searched: its name, or its code. */
  start: string
  onNext: (title: Title) => void
  onBack: () => void
}) {
  const id = useId()
  const [typed, setTyped] = useState(() => handTitleStart(start))
  const [tried, setTried] = useState(false)
  const errors = handTitleErrors(typed)
  const shown = tried ? errors : {}
  return (
    <form
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!errors.name && !errors.isin) onNext(handTitle(typed))
      }}
    >
      <StepTitle title="Ton titre" note="Son nom et son code" />
      <div className="card-surface rounded-card space-y-4 p-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-name`}>Son nom</Label>
          <Input
            id={`${id}-name`}
            autoFocus
            maxLength={200}
            autoComplete="off"
            value={typed.name}
            aria-invalid={shown.name !== undefined}
            aria-describedby={shown.name ? `${id}-name-error` : undefined}
            onChange={(event) =>
              setTyped({ ...typed, name: event.target.value })
            }
          />
          {shown.name && (
            <FieldError id={`${id}-name-error`}>{shown.name}</FieldError>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-isin`}>Son code (ISIN)</Label>
          <Input
            id={`${id}-isin`}
            maxLength={16}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="FR0000000000"
            value={typed.isin}
            aria-invalid={shown.isin !== undefined}
            aria-describedby={`${id}-isin-help`}
            onChange={(event) =>
              setTyped({ ...typed, isin: event.target.value })
            }
          />
          {shown.isin ? (
            <FieldError id={`${id}-isin-help`}>{shown.isin}</FieldError>
          ) : (
            <p id={`${id}-isin-help`} className="text-muted-foreground text-sm">
              12 caractères, à côté du nom chez ton courtier
            </p>
          )}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          fullWidth
          onClick={onBack}
        >
          Retour
        </Button>
        <Button type="submit" size="lg" fullWidth>
          Continuer
        </Button>
      </div>
    </form>
  )
}
