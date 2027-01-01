import { titlesWord } from '@capi/shared/holding'
import { shortName } from '@capi/shared/positions'
import { QUESTIONS } from '@capi/shared/questions'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  titleBody,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title, TitleDraft } from '@capi/shared/titles'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { HoldingCard } from '#/steps/HoldingAmount'
import { HoldingsList } from '#/steps/HoldingsList'
import { BlueContext } from '#/steps/ink'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { Refused } from '#/ui/PanelParts'
import { backTo } from '#/ui/PanelTop'
import { removeLine, saveLine } from './queries'
import { HandTitleFields, TitleBadge, TitleRows } from './TitleFields'
import { useSave } from './use-save'
import { useSecuritySearch } from './use-security-search'

/** The room the keys take at the panel's foot: one, or « Retirer » too. */
const FOOT = { adding: 190, held: 250 }

/**
 * Adds a title to a PEA or a compte-titres, or corrects one, as of today
 * (ADR 0006: today's statement, or a copy of the latest one dated today), or
 * takes it off (sold). The first steps' « Un par un » in a half panel
 * (#1955): a name searched, then one big figure, how many. A title already
 * there opens on its figure.
 */
export function LineForm({
  accountId,
  line,
  lines,
}: {
  accountId: string
  /** The title to correct; a new one without it. */
  line?: PositionLineDto
  /** What the account holds: one of them found again is corrected. */
  lines: readonly PositionLineDto[]
}) {
  const [typed, setTyped] = useState('')
  const [byHand, setByHand] = useState(false)
  const [draft, setDraft] = useState(() => line && titleDraft(line, line))
  const pick = (title: Title) => {
    haptic.open()
    setDraft(
      titleDraft(
        title,
        lines.find(({ isin }) => isin === title.isin),
      ),
    )
  }
  return (
    // The page is the panel's, never the welcome's blue.
    <BlueContext value={false}>
      {draft ? (
        <AmountPage
          accountId={accountId}
          draft={draft}
          held={lines.some(({ isin }) => isin === draft.title.isin)}
          onChange={setDraft}
          onBack={line ? undefined : () => setDraft(undefined)}
        />
      ) : byHand ? (
        <HandTitlePage
          start={typed}
          onNext={pick}
          onBack={() => setByHand(false)}
        />
      ) : (
        <SearchPage
          typed={typed}
          onType={setTyped}
          onPick={pick}
          onByHand={() => setByHand(true)}
        />
      )}
    </BlueContext>
  )
}

/** How many of it, the price of one, what was paid, and all of them. */
function AmountPage({
  accountId,
  draft,
  held,
  onChange,
  onBack,
}: {
  accountId: string
  draft: TitleDraft
  /** The account has it already: corrected, or taken off. */
  held: boolean
  onChange: (draft: TitleDraft) => void
  onBack?: () => void
}) {
  const { busy, refusal, run } = useSave()
  const { title, quantity } = draft
  const figures = titleFigures(draft)
  const name = shortName(title.name)
  const remove = () =>
    ask({
      question: QUESTIONS.line(name),
      run: () =>
        void run(
          () => removeLine(accountId, title.isin),
          `Titre retiré · ${name}`,
        ),
    })
  return (
    <>
      <PanelPage
        title="Combien tu en as ?"
        back={backTo(onBack)}
        foot={held ? FOOT.held : FOOT.adding}
      >
        <HoldingCard
          badge={<TitleBadge title={title} big />}
          name={name}
          unit={titlesWord(figures.quantity)}
          value={quantity}
          onChange={(next) => onChange({ ...draft, quantity: next })}
          autoFocus={!held}
        >
          <TitleRows draft={draft} onChange={onChange} withPaid />
        </HoldingCard>
      </PanelPage>
      <SaveDock
        label={held ? 'Enregistrer' : 'Ajouter'}
        onSave={() =>
          void run(
            () => saveLine(accountId, title.isin, titleBody(draft)),
            `Titre ${held ? 'mis à jour' : 'ajouté'} · ${name}`,
          )
        }
        busy={busy}
        disabled={!figures.ready}
        above={<Refused text={refusal} />}
        deleteLabel="Retirer"
        onDelete={held ? remove : undefined}
      />
    </>
  )
}

/** Which title: its name searched, the most common ones before that. */
function SearchPage({
  typed,
  onType,
  onPick,
  onByHand,
}: {
  typed: string
  onType: (typed: string) => void
  onPick: (title: Title) => void
  onByHand: () => void
}) {
  const { found, waiting, failed } = useSecuritySearch(typed)
  return (
    <PanelPage title="Ajouter un titre">
      <HoldingsList
        held={[]}
        onOpen={() => undefined}
        search={{
          placeholder: 'Une action, un ETF…',
          typed,
          onType,
          found: found.map((title) => ({
            id: title.isin,
            badge: <TitleBadge title={title} />,
            name: shortName(title.name),
          })),
          waiting,
          failed,
          onPick: (isin) => onPick(found.find((one) => one.isin === isin)!),
          otherwise: {
            label: 'Pas trouvé ? L’ajouter à la main',
            onSelect: onByHand,
          },
        }}
      />
    </PanelPage>
  )
}

/** One that no list knows. */
function HandTitlePage({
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
    <>
      <PanelPage
        title="Son nom et son code"
        back={backTo(onBack)}
        foot={FOOT.adding}
      >
        <HandTitleFields
          typed={typed}
          onChange={setTyped}
          errors={tried ? errors : {}}
        />
      </PanelPage>
      <SaveDock
        label="Suivant"
        onSave={() => {
          setTried(true)
          if (!errors.name && !errors.isin) onNext(handTitle(typed))
        }}
      />
    </>
  )
}
