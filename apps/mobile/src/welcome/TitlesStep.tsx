import { heldText, titlesWord } from '@capi/shared/holding'
import { formatWholeEuros } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title as Security, TitleDraft } from '@capi/shared/titles'
import { WELCOME_KIND_NAMES } from '@capi/shared/welcome'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useAttempt } from '#/auth/use-attempt'
import { positionsQuery, removeLine } from '#/investments/queries'
import {
  HandTitleFields,
  TitleBadge,
  TitleRows,
} from '#/investments/TitleFields'
import { useSecuritySearch } from '#/investments/use-security-search'
import { haptic } from '#/lib/haptics'
import { accountsQuery, refreshAll } from '#/lib/queries'
import { HoldingAmount } from '#/steps/HoldingAmount'
import { HoldingsList } from '#/steps/HoldingsList'
import { keepTitle } from './flow'
import { Key, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

/** What the user's own account of that kind holds, once there is one. */
function useHeld(kind: 'brokerage' | 'securities') {
  const accounts = useQuery(accountsQuery)
  const own = accounts.data?.find(
    (account) => account.type === kind && account.archivedAt === null,
  )
  const positions = useQuery({
    ...positionsQuery(own?.id ?? ''),
    enabled: own !== undefined,
  })
  return {
    accountId: own?.id,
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
}: {
  kind: 'brokerage' | 'securities'
  onDone: () => void
  onBack: () => void
}) {
  const [typed, setTyped] = useState('')
  const [draft, setDraft] = useState<TitleDraft | null>(null)
  const [byHand, setByHand] = useState(false)
  const { found, waiting, failed } = useSecuritySearch(typed)
  const { accountId, lines, totalCents } = useHeld(kind)
  const name = WELCOME_KIND_NAMES[kind]
  /** The one chosen, with what is held of it already. */
  const open = (title: Security) =>
    setDraft(
      titleDraft(
        title,
        lines.find(({ isin }) => isin === title.isin),
      ),
    )
  if (draft)
    return (
      <TitleAmount
        kind={kind}
        accountId={accountId}
        draft={draft}
        held={lines.some(({ isin }) => isin === draft.title.isin)}
        onChange={setDraft}
        onDone={() => {
          setDraft(null)
          setByHand(false)
          setTyped('')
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
        waiting,
        failed,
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
  kind,
  accountId,
  draft,
  held,
  onChange,
  onDone,
  onBack,
}: {
  kind: 'brokerage' | 'securities'
  /** The account it goes to; made with its first title, never before. */
  accountId: string | undefined
  draft: TitleDraft
  /** It is on the list already: corrected, or taken off. */
  held: boolean
  onChange: (draft: TitleDraft) => void
  onDone: () => void
  onBack: () => void
}) {
  /** Made by a try whose title was refused: used by the next one. */
  const made = useRef(accountId ?? null)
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
      badge={<TitleBadge title={title} big />}
      name={shortName(title.name)}
      unit={titlesWord(figures.quantity)}
      value={quantity}
      onChange={(next) => onChange({ ...draft, quantity: next })}
      addLabel={held ? 'Enregistrer' : 'Ajouter'}
      onAdd={() => attempt(() => keepTitle(kind, draft, made))}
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
