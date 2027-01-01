import { heldText } from '@capi/shared/holding'
import { formatWholeEuros } from '@capi/shared/money'
import { titleCode, titleDraft, titleFigures } from '@capi/shared/titles'
import type { Title } from '@capi/shared/titles'
import { useState } from 'react'
import { TitleBadge } from '#/investments/TitleBadge'
import { TitleRows } from '#/investments/TitleFields'
import { HoldingCard } from '#/steps/HoldingAmount'
import { HoldingsList } from '#/steps/HoldingsList'
import { BlueContext } from '#/steps/ink'
import { Shown } from './Frame'

const nothing = () => undefined

const TITLES: Title[] = [
  {
    isin: 'ZZ00MSCIWD03',
    name: 'ETF Monde',
    ticker: 'MND',
    kind: 'etf',
    priceEur: '612.40',
  },
  {
    isin: 'ZZ00EUROPE02',
    name: 'ETF Europe grandes entreprises',
    ticker: 'EUR',
    kind: 'etf',
    priceEur: '48.25',
  },
]

const HELD = TITLES.map((title, at) => ({
  id: title.isin,
  badge: <TitleBadge title={title} />,
  name: title.name,
  detail: heldText(at === 0 ? '5' : '1200', title.priceEur),
  amount: formatWholeEuros(at === 0 ? 306_200 : 5_790_000),
}))

/** What is held, one after the other, and how many of one (#1955). */
export function Holdings() {
  const [typed, setTyped] = useState('')
  const [draft, setDraft] = useState(() => ({
    ...titleDraft(TITLES[0]),
    quantity: '5',
  }))
  const figures = titleFigures(draft)
  const search = {
    placeholder: 'En ajouter un autre',
    typed,
    onType: setTyped,
    found: TITLES.map((title) => ({
      id: title.isin,
      badge: <TitleBadge title={title} />,
      name: title.name,
      detail: titleCode(title),
    })),
    waiting: false,
    failed: false,
    onPick: nothing,
    otherwise: { label: 'Pas trouvé ? L’ajouter à la main', onSelect: nothing },
  }
  return (
    <BlueContext value={false}>
      <Shown title="Ce qu’on a">
        <HoldingsList held={HELD} onOpen={nothing} search={search} />
      </Shown>
      <Shown title="Rien encore">
        <HoldingsList
          held={[]}
          onOpen={nothing}
          search={{ ...search, placeholder: 'Nom, code ou ISIN' }}
        />
      </Shown>
      <Shown title="Combien">
        <HoldingCard
          badge={<TitleBadge title={draft.title} size="head" />}
          name={draft.title.name}
          detail={titleCode(draft.title)}
          worthCents={figures.totalCents}
          gain={figures.gain}
          value={draft.quantity}
          onChange={(quantity) => setDraft({ ...draft, quantity })}
          autoFocus={false}
        >
          <TitleRows draft={draft} onChange={setDraft} withPaid />
        </HoldingCard>
      </Shown>
    </BlueContext>
  )
}
