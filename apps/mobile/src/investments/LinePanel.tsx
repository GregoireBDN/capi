import { shortName } from '@capi/shared/positions'
import { QUESTIONS } from '@capi/shared/questions'
import {
  ADD_TITLE,
  BY_HAND,
  handTitle,
  handTitleErrors,
  handTitleStart,
  titleBody,
  titleCode,
  titleCodes,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title, TitleDraft } from '@capi/shared/titles'
import { Pencil } from 'lucide-react-native'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { MoneyPage } from '#/amount/MoneyPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { HoldingCard } from '#/steps/HoldingAmount'
import { FoundHoldings, SearchBox } from '#/steps/HoldingsList'
import { BlueContext } from '#/steps/ink'
import { Button } from '#/ui/Button'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelListPage } from '#/ui/PanelListPage'
import { PanelPage } from '#/ui/PanelPage'
import { Refused } from '#/ui/PanelParts'
import { backTo } from '#/ui/PanelTop'
import { removeLine, saveLine } from './queries'
import { titleBadge } from './TitleBadge'
import { HandTitleFields, TitleRows } from './TitleFields'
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
  kind,
  line,
  lines,
  onBack,
}: {
  accountId: string
  kind: keyof typeof ADD_TITLE
  /** The title to correct; a new one without it. */
  line?: PositionLineDto
  /** What the account holds: one of them found again is corrected. */
  lines: readonly PositionLineDto[]
  /** From the title's own page: back to it, by ‹ or once saved. */
  onBack?: () => void
}) {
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
  const { search, typed } = useSecuritySearch({ onPick: pick })
  return (
    // The page is the panel's, never the welcome's blue.
    <BlueContext value={false}>
      {draft ? (
        <AmountPage
          accountId={accountId}
          addLabel={ADD_TITLE[kind]}
          draft={draft}
          held={lines.some(({ isin }) => isin === draft.title.isin)}
          onChange={setDraft}
          onBack={onBack ?? (() => setDraft(undefined))}
          onDone={onBack}
        />
      ) : byHand ? (
        <HandTitlePage
          start={typed}
          onNext={pick}
          onBack={() => setByHand(false)}
        />
      ) : (
        <PanelListPage
          title="Ajouter un titre"
          search={<SearchBox search={search} />}
          turn={typed}
          foot={
            <Button
              kind="card"
              icon={Pencil}
              label={BY_HAND}
              onPress={() => {
                haptic.open()
                setByHand(true)
              }}
            />
          }
        >
          <FoundHoldings search={search} />
        </PanelListPage>
      )}
    </BlueContext>
  )
}

/** How many of it, the price of one, what was paid, and all of them. */
function AmountPage({
  accountId,
  addLabel,
  draft,
  held,
  onChange,
  onBack,
  onDone,
}: {
  accountId: string
  addLabel: string
  draft: TitleDraft
  /** The account has it already: corrected, or taken off. */
  held: boolean
  onChange: (draft: TitleDraft) => void
  onBack: () => void
  /** Once saved; the panel closes without it. */
  onDone?: () => void
}) {
  const { busy, refusal, run } = useSave(onDone)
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
      <MoneyPage foot={held ? FOOT.held : FOOT.adding}>
        <HoldingCard
          badge={titleBadge(title)}
          name={name}
          detail={held ? titleCodes(title) : titleCode(title)}
          worthCents={figures.totalCents}
          gain={figures.gain}
          value={quantity}
          onChange={(next) => onChange({ ...draft, quantity: next })}
          autoFocus={!held}
          onBack={onBack}
        >
          <TitleRows draft={draft} onChange={onChange} withPaid />
        </HoldingCard>
      </MoneyPage>
      <SaveDock
        label={held ? 'Enregistrer' : addLabel}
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
