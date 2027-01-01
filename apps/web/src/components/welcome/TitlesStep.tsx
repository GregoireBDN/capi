import { heldText, titlesWord } from '@capi/shared/holding'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import { titleDraft, titleFigures } from '@capi/shared/titles'
import type { Title, TitleDraft } from '@capi/shared/titles'
import { WELCOME_KIND_NAMES } from '@capi/shared/welcome'
import { useId, useState } from 'react'
import { TitleBadge, useSecuritySearch } from '#/components/positions'
import { HandTitleStep } from './HandTitleStep'
import { HoldingAmount, HoldingRow } from './HoldingAmount'
import { HoldingsList } from './HoldingsList'
import { useTitles } from './use-titles'

/** What a search shows at once; the rest comes with more letters. */
const SHOWN = 8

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
}: {
  kind: 'brokerage' | 'securities'
  onDone: () => void
  onBack: () => void
}) {
  const [typed, setTyped] = useState('')
  const [draft, setDraft] = useState<TitleDraft | null>(null)
  const [byHand, setByHand] = useState(false)
  const search = useSecuritySearch(typed)
  const { lines, totalCents, keep, drop } = useTitles(kind)
  const name = WELCOME_KIND_NAMES[kind]
  /** The one chosen, with what is held of it already. */
  const open = (title: Title) => {
    const line = lines.find(({ isin }) => isin === title.isin)
    keep.reset()
    setDraft(titleDraft(title, line?.quantity))
  }
  const close = () => {
    setDraft(null)
    setByHand(false)
    setTyped('')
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
  const found = search.found.slice(0, SHOWN)
  return (
    <HoldingsList
      title="Tes titres"
      note={`Dans ton ${name}`}
      total={
        lines.length > 0
          ? { label: `Ton ${name}`, value: formatWholeEuros(totalCents) }
          : null
      }
      held={lines.map((line) => ({
        id: line.isin,
        badge: <TitleBadge title={line} />,
        name: shortName(line.name),
        detail: heldText(line.quantity, line.priceEur),
        amount:
          line.valueCents === null
            ? 'Sans prix'
            : formatWholeEuros(line.valueCents),
      }))}
      onOpen={(isin) => open(lines.find((line) => line.isin === isin)!)}
      search={{
        placeholder:
          lines.length > 0 ? 'En ajouter un autre' : 'Une action, un ETF…',
        typed,
        onType: setTyped,
        found: found.map((title) => ({
          id: title.isin,
          badge: <TitleBadge title={title} />,
          name: shortName(title.name),
        })),
        waiting: search.waiting,
        failed: search.failed,
        onPick: (isin) => open(found.find((title) => title.isin === isin)!),
        otherwise: {
          label: 'Pas trouvé ? L’ajouter à la main',
          onSelect: () => setByHand(true),
        },
      }}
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
  const id = useId()
  const { title, quantity, price } = draft
  const figures = titleFigures(draft)
  return (
    <HoldingAmount
      badge={<TitleBadge title={title} big />}
      name={shortName(title.name)}
      unit={titlesWord(figures.quantity)}
      value={quantity}
      onChange={(next) => onChange({ ...draft, quantity: next })}
      addLabel={held ? 'Enregistrer' : 'Ajouter'}
      onAdd={onKeep}
      onBack={onBack}
      onRemove={held ? onRemove : undefined}
      disabled={!figures.ready}
      busy={busy}
      failure={failed ? 'Pas enregistré, réessaie' : null}
    >
      <HoldingRow label="Prix d’un titre" htmlFor={id}>
        <span className="field-fill inline-flex h-[44px] items-center gap-1 rounded-[14px] px-3">
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={price}
            onChange={(event) =>
              onChange({ ...draft, price: event.target.value })
            }
            style={{ width: `${Math.max(price.length, 4) + 1}ch` }}
            className="placeholder:text-muted-foreground max-w-[9ch] min-w-0 bg-transparent text-right text-[16px] outline-none"
          />
          <span aria-hidden>€</span>
        </span>
      </HoldingRow>
      <HoldingRow label="En tout">
        {figures.totalCents === null ? '—' : formatCents(figures.totalCents)}
      </HoldingRow>
    </HoldingAmount>
  )
}
