import { formatWholeEuros } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  TITLES_IN,
  titleCode,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title as Security, TitleDraft } from '@capi/shared/titles'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAttempt } from '#/auth/use-attempt'
import type { AddTrail } from '#/crypto/add/AddCrypto'
import { positionsQuery, removeLine } from '#/investments/queries'
import { TitleBadge } from '#/investments/TitleBadge'
import { HandTitleFields, TitleRows } from '#/investments/TitleFields'
import { heldTitle, useSecuritySearch } from '#/investments/use-security-search'
import { haptic } from '#/lib/haptics'
import { accountsQuery, refreshAll } from '#/lib/queries'
import { HoldingAmount } from '#/steps/HoldingAmount'
import { HoldingsList } from '#/steps/HoldingsList'
import { keepTitle, titlesAccount } from './flow'
import { Key, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'
import { useStepTrail } from './use-step-trail'

/**
 * What it holds, once it is made. A PEA is the one the user has: the law
 * allows no second one. A compte-titres is another one each time, as every
 * line of « Tu as aussi ? ».
 */
function useHeld(kind: 'brokerage' | 'securities') {
  const accounts = useQuery(accountsQuery)
  /** The one filled here, also after a try whose title was refused. */
  const [made, setMade] = useState<string>()
  const own = accounts.data?.find(
    ({ id, type, archivedAt }) =>
      id === made ||
      (kind === 'brokerage' && type === kind && archivedAt === null),
  )
  const positions = useQuery({
    ...positionsQuery(own?.id ?? ''),
    enabled: own !== undefined,
  })
  const accountId = own?.id ?? made
  return {
    accountId,
    keep: async (draft: TitleDraft) => {
      const id = accountId ?? (await titlesAccount(kind))
      setMade(id)
      await keepTitle(id, draft)
    },
    lines: positions.data?.lines ?? [],
    totalCents: positions.data?.totals.pricedValueCents ?? 0,
  }
}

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
  /** Its own screens, for the swipe from the edge. */
  onTrail: (trail: AddTrail | null) => void
}) {
  const [draft, setDraft] = useState<TitleDraft | null>(null)
  const [byHand, setByHand] = useState(false)
  useStepTrail(onTrail, 1 + Number(byHand) + Number(draft !== null), () => {
    if (draft) setDraft(null)
    else if (byHand) setByHand(false)
    else onBack()
  })
  const { accountId, keep, lines, totalCents } = useHeld(kind)
  const name = TITLES_IN[kind]
  /** The one chosen, with what is held of it already. */
  const open = (title: Security) =>
    setDraft(
      titleDraft(
        title,
        lines.find(({ isin }) => isin === title.isin),
      ),
    )
  const { search, typed, clear } = useSecuritySearch({
    placeholder: lines.length > 0 ? 'En ajouter un autre' : undefined,
    onPick: open,
    onByHand: () => setByHand(true),
  })
  if (draft)
    return (
      <TitleAmount
        accountId={accountId}
        keep={keep}
        draft={draft}
        held={lines.some(({ isin }) => isin === draft.title.isin)}
        onChange={setDraft}
        onDone={() => {
          setDraft(null)
          setByHand(false)
          clear()
        }}
        onBack={() => setDraft(null)}
      />
    )
  if (byHand)
    return (
      <HandTitleStep
        start={typed}
        onNext={open}
        onBack={() => setByHand(false)}
      />
    )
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
  accountId,
  keep,
  draft,
  held,
  onChange,
  onDone,
  onBack,
}: {
  accountId: string | undefined
  /** Keeps it in the account, made with its first title, never before. */
  keep: (draft: TitleDraft) => Promise<void>
  draft: TitleDraft
  /** It is on the list already: corrected, or taken off. */
  held: boolean
  onChange: (draft: TitleDraft) => void
  onDone: () => void
  onBack: () => void
}) {
  const { busy, failure, run } = useAttempt()
  const { title, quantity } = draft
  const figures = titleFigures(draft)
  const attempt = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work()
      haptic.done()
      onDone()
    }, 'Pas enregistré, réessaie')
  return (
    <HoldingAmount
      badge={<TitleBadge title={title} size="head" />}
      name={shortName(title.name)}
      detail={titleCode(title)}
      worthCents={figures.totalCents}
      value={quantity}
      onChange={(next) => onChange({ ...draft, quantity: next })}
      addLabel={held ? 'Enregistrer' : 'Ajouter'}
      onAdd={() => attempt(() => keep(draft))}
      onBack={onBack}
      onRemove={
        held && accountId
          ? () =>
              attempt(async () => {
                await removeLine(accountId, title.isin)
                await refreshAll()
              })
          : undefined
      }
      // Without its price the PEA would have no value on « Tu as ».
      disabled={!figures.ready || figures.priceEur === null}
      busy={busy}
      failure={failure}
    >
      <TitleRows draft={draft} onChange={onChange} />
    </HoldingAmount>
  )
}

/** A share or a fund no list knows, typed by hand. */
function HandTitleStep({
  start,
  onNext,
  onBack,
}: {
  /** What was searched: its name, or its code. */
  start: string
  onNext: (title: Security) => void
  onBack: () => void
}) {
  const [typed, setTyped] = useState(() => handTitleStart(start))
  const [tried, setTried] = useState(false)
  const errors = handTitleErrors(typed)
  return (
    <>
      <Rise at={0}>
        <Title title="Ton titre" note="Son nom et son code" />
      </Rise>
      <Rise at={1}>
        <HandTitleFields
          typed={typed}
          onChange={setTyped}
          errors={tried ? errors : {}}
        />
      </Rise>
      <Foot>
        <KeyPair
          back={<Key quiet label="Retour" onPress={onBack} />}
          on={
            <Key
              label="Continuer"
              onPress={() => {
                setTried(true)
                if (!errors.name && !errors.isin) onNext(handTitle(typed))
              }}
            />
          }
        />
      </Foot>
    </>
  )
}
