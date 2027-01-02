import { handTitle, handTitleErrors, handTitleStart } from '@capi/shared/titles'
import type { Title } from '@capi/shared/titles'
import { Button } from '@capi/ui'
import { useState } from 'react'
import { HandTitleFields } from '#/components/positions'
import { StepTitle } from './parts'

/** A share or a fund no list knows (#1955), typed by hand. */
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
  const [typed, setTyped] = useState(() => handTitleStart(start))
  const [tried, setTried] = useState(false)
  const errors = handTitleErrors(typed)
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
      <HandTitleFields
        typed={typed}
        onChange={setTyped}
        errors={tried ? errors : {}}
      />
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
