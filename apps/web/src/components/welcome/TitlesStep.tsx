import { formatWholeEuros } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import {
  TITLES_IN,
  titleCode,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title, TitleDraft } from '@capi/shared/titles'
import { useState } from 'react'
import {
  heldTitle,
  TitleBadge,
  TitleRows,
  useSecuritySearch,
} from '#/components/positions'
import { HoldingAmount, HoldingsList } from '#/components/steps'
import { useStepTrail } from './back-key'
import type { StepTrail } from './back-key'
import { HandTitleStep } from './HandTitleStep'
import { useTitles } from './use-titles'

/**
 * A PEA or a compte-titres from « Tu as » (#1955, the owner, 2027-01-01:
 * « on ne met jamais le solde, on entre toujours titre ou ETF et leurs
 * quantités »; « Un par un »): a title searched by its name, then how many,
 * and the next one. Its value is never asked: it follows.
 */
export function TitlesStep({
  kind,
  onDone,
  onBack,
  onTrail,
}: {
  kind: 'brokerage' | 'securities'
  onDone: () => void
  onBack: () => void
  /** Its own screens, for the browser's back. */
  onTrail: (trail: StepTrail | null) => void
}) {
  const [draft, setDraft] = useState<TitleDraft | null>(null)
  const [byHand, setByHand] = useState(false)
  useStepTrail(onTrail, 1 + Number(byHand) + Number(draft !== null), () => {
    if (draft) setDraft(null)
    else if (byHand) setByHand(false)
    else onBack()
  })
  const { lines, totalCents, keep, drop } = useTitles(kind)
  const name = TITLES_IN[kind]
  /** The one chosen, with what is held of it already. */
  const open = (title: Title) => {
    const line = lines.find(({ isin }) => isin === title.isin)
    keep.reset()
    setDraft(titleDraft(title, line))
  }
  const { search, typed, clear } = useSecuritySearch({
    placeholder: lines.length > 0 ? 'En ajouter un autre' : undefined,
    onPick: open,
    onByHand: () => setByHand(true),
  })
  const close = () => {
    setDraft(null)
    setByHand(false)
    clear()
  }

  if (draft) {
    const held = lines.some(({ isin }) => isin === draft.title.isin)
    return (
      <TitleAmount
        draft={draft}
        held={held}
        onChange={setDraft}
        busy={keep.isPending || drop.isPending}
        failed={keep.isError || drop.isError}
        onKeep={() => keep.mutate(draft, { onSuccess: close })}
        onRemove={() => drop.mutate(draft.title.isin, { onSuccess: close })}
        onBack={() => setDraft(null)}
      />
    )
  }
  if (byHand) {
    return (
      <HandTitleStep
        start={typed}
        onNext={open}
        onBack={() => setByHand(false)}
      />
    )
  }
  return (
    <HoldingsList
      title="Tes titres"
      note={`Dans ton ${name}`}
      total={
        lines.length > 0
          ? { label: `Ton ${name}`, value: formatWholeEuros(totalCents) }
          : null
      }
      held={lines.map(heldTitle)}
      onOpen={(isin) => open(lines.find((line) => line.isin === isin)!)}
      search={search}
      onBack={onBack}
      onDone={onDone}
    />
  )
}

/** How many of it, the price of one, and all of them. */
function TitleAmount({
  draft,
  held,
  onChange,
  busy,
  failed,
  onKeep,
  onRemove,
  onBack,
}: {
  draft: TitleDraft
  /** It is on the list already: corrected, or taken off. */
  held: boolean
  onChange: (draft: TitleDraft) => void
  busy: boolean
  failed: boolean
  onKeep: () => void
  onRemove: () => void
  onBack: () => void
}) {
  const { title, quantity } = draft
  const figures = titleFigures(draft)
  return (
    <HoldingAmount
      badge={<TitleBadge title={title} size="lg" />}
      name={shortName(title.name)}
      detail={titleCode(title)}
      worthCents={figures.totalCents}
      value={quantity}
      onChange={(next) => onChange({ ...draft, quantity: next })}
      addLabel={held ? 'Enregistrer' : 'Ajouter'}
      onAdd={onKeep}
      onBack={onBack}
      onRemove={held ? onRemove : undefined}
      // Without its price the PEA would have no value on « Tu as ».
      disabled={!figures.ready || figures.priceEur === null}
      busy={busy}
      failure={failed ? 'Pas enregistré, réessaie' : null}
    >
      <TitleRows draft={draft} onChange={onChange} />
    </HoldingAmount>
  )
}
