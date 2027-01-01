import { MODULE_GLYPHS } from '@capi/shared/module-settings'
import { MODULES, modulesOf } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { WelcomeSummary } from '@capi/shared/welcome'
import {
  deckCards,
  deckChosen,
  deckKept,
  deckLine,
  deckStart,
  deckTitle,
} from '@capi/shared/welcome-deck'
import type { DeckAnswers } from '@capi/shared/welcome-deck'
import { hasInvested } from '@capi/shared/welcome-worth'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { modulesControllerChoose } from '#/api'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import {
  accountsQuery,
  dataOf,
  modulesQuery,
  queryClient,
  refreshAll,
  useModuleClosed,
} from '#/lib/queries'
import { Card } from '#/ui/Card'
import { welcomeSummaryQuery } from './flow'
import { useInk } from './ink'
import { NeedCards } from './NeedCards'
import { Key, PickRow, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

interface NeedsProps {
  /** What was answered, kept by the welcome: « Retour » finds it again. */
  answers: DeckAnswers
  onAnswers: (answers: DeckAnswers) => void
  /** Chosen and saved before: what is on is what was answered. */
  chosen: boolean
  onBack: () => void
  onDone: () => void
}

/**
 * « On garde quoi ? », before any account (the owner, 2027-01-01: asked after
 * a PEA was entered, « Placements » made no sense), once what Capi found is
 * known.
 */
export function NeedsStep(props: NeedsProps) {
  const ink = useInk()
  const summary = useQuery(welcomeSummaryQuery)
  const modules = useQuery(modulesQuery)
  const accounts = useQuery(accountsQuery)
  if (summary.isPending || modules.isPending || accounts.isPending) {
    return <ActivityIndicator color={ink.text} style={{ flex: 1 }} />
  }
  const states = modules.data?.modules
  return (
    <Needs
      summary={summary.data}
      invested={hasInvested(accounts.data ?? [])}
      on={(id) =>
        states?.find((module) => module.id === id)?.enabled ??
        MODULES[id].defaultOn
      }
      {...props}
    />
  )
}

/**
 * One card at a time, « Oui » or « Non » (#1910, the owner, 2027-01-01,
 * over ten ticks nobody could choose from). No answer is final: a card comes
 * back with its answer, and the list at the end changes any of them. Saved
 * at once by its key, never before.
 */
function Needs({
  summary,
  invested,
  on,
  answers: here,
  onAnswers,
  chosen,
  onBack,
  onDone,
}: NeedsProps & {
  summary: WelcomeSummary | undefined
  invested: boolean
  on: (id: ModuleId) => boolean
}) {
  const isClosed = useModuleClosed()
  // The same cards to the end: saving reads the modules again.
  const [cards] = useState(() => deckCards(summary, invested, isClosed))
  const answers = chosen ? deckChosen(cards, here, on) : here
  /** The card asked; past the last one, the list of them all. */
  const [at, setAt] = useState(() => deckStart(cards, answers))
  const { busy, failure, run } = useAttempt()
  const answer = (id: ModuleId, yes: boolean) =>
    onAnswers({ ...answers, [id]: yes })
  const save = () =>
    void run(async () => {
      const saved = await dataOf(
        modulesControllerChoose<true>({
          body: { enabled: modulesOf(deckKept(cards, answers, on)) },
        }),
      )
      // « Tu as », next, offers only what was kept.
      queryClient.setQueryData(modulesQuery.queryKey, saved)
      haptic.done()
      void refreshAll()
      onDone()
    }, 'Pas enregistré, réessaie')
  const card = cards.at(at)

  if (card)
    return (
      <NeedCards
        cards={cards}
        at={at}
        answers={answers}
        onAnswer={(yes) => {
          answer(card.id, yes)
          setAt(at + 1)
        }}
        onBack={at > 0 ? () => setAt(at - 1) : onBack}
      />
    )
  return (
    <>
      <Rise at={0}>
        <Title
          small
          title={deckTitle(cards.filter(({ id }) => answers[id]).length)}
          note="Touche pour changer d’avis."
        />
      </Rise>
      <Rise at={1}>
        <Card style={{ paddingVertical: 4, paddingHorizontal: 6 }}>
          {cards.map((one) => (
            <PickRow
              key={one.id}
              glyph={MODULE_GLYPHS[one.id]}
              label={deckLine(one)}
              on={answers[one.id] ?? false}
              onPress={() => answer(one.id, !answers[one.id])}
            />
          ))}
        </Card>
      </Rise>
      <Failure>{failure}</Failure>
      <Foot>
        <KeyPair
          back={
            <Key
              quiet
              label="Retour"
              disabled={busy}
              onPress={() => setAt(cards.length - 1)}
            />
          }
          on={<Key label="Continuer" busy={busy} onPress={save} />}
        />
      </Foot>
    </>
  )
}
