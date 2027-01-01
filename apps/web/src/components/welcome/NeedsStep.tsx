import { MODULE_GLYPHS } from '@capi/shared/module-settings'
import { MODULES, modulesOf } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import {
  deckCards,
  deckChosen,
  deckKept,
  deckLine,
  deckStart,
  deckTitle,
} from '@capi/shared/welcome-deck'
import type { DeckAnswers } from '@capi/shared/welcome-deck'
import type { WelcomeSummary } from '@capi/shared/welcome'
import { hasInvested } from '@capi/shared/welcome-worth'
import { Button, Skeleton } from '@capi/ui'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { modulesControllerChoose } from '#/api'
import { SettingsTile } from '#/components/settings'
import { forgetModules } from '#/lib/module-guard'
import { useModuleClosed, useModuleStates } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { toast } from '#/lib/toast'
import { NeedCards } from './NeedCards'
import { PickRow, PickRows, PickTick, StepTitle } from './parts'
import { welcomeSummaryQuery } from './queries'

const SAVE_ERROR = 'Modules pas enregistrés, réessayez'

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
  const summary = useQuery(welcomeSummaryQuery)
  const accounts = useQuery(accountsQuery)
  if (summary.isPending || accounts.isPending) {
    return (
      <>
        <StepTitle title="On garde quoi&nbsp;?" />
        <Skeleton className="h-96 w-full" aria-label="Chargement" />
      </>
    )
  }
  return (
    <Needs
      summary={summary.data}
      invested={hasInvested(accounts.data ?? [])}
      {...props}
    />
  )
}

/**
 * One card at a time, « Oui » or « Non » (#1910, the owner, 2027-01-01,
 * over ten ticks nobody could choose from). No answer is final: a card comes
 * back with its answer, and the list at the end changes any of them. Saved
 * at once by its key, never before. A module is switched on with those
 * under it; a switch hides, never deletes (ADR 0013 § 1), and everything
 * changes later in Réglages › Modules.
 */
function Needs({
  summary,
  invested,
  answers: here,
  onAnswers,
  chosen,
  onBack,
  onDone,
}: NeedsProps & { summary?: WelcomeSummary; invested: boolean }) {
  const loaded = useModuleStates()
  const isClosed = useModuleClosed()
  const router = useRouter()
  const on = (id: ModuleId) =>
    loaded?.find((state) => state.id === id)?.enabled ?? MODULES[id].defaultOn
  // The same cards to the end: saving reads the modules again.
  const [cards] = useState(() => deckCards(summary, invested, isClosed))
  const answers = chosen ? deckChosen(cards, here, on) : here
  /** The card asked; past the last one, the list of them all. */
  const [at, setAt] = useState(() => deckStart(cards, answers))
  const save = useMutation({
    mutationFn: () =>
      modulesControllerChoose({
        body: { enabled: modulesOf(deckKept(cards, answers, on)) },
        throwOnError: true,
      }),
    onSuccess: async () => {
      // Navigation, dashboard and guards read the new states.
      forgetModules()
      await router.invalidate()
      onDone()
    },
    onError: () => toast.error(SAVE_ERROR),
  })
  const answer = (id: ModuleId, yes: boolean) =>
    onAnswers({ ...answers, [id]: yes })
  const card = cards.at(at)

  if (card) {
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
  }
  return (
    <>
      <StepTitle
        small
        title={deckTitle(cards.filter(({ id }) => answers[id]).length)}
        note="Touche pour changer d’avis."
      />
      <PickRows>
        {cards.map((one) => {
          const yes = answers[one.id] ?? false
          return (
            <PickRow
              key={one.id}
              label={deckLine(one)}
              pressed={yes}
              leading={
                <SettingsTile
                  glyph={MODULE_GLYPHS[one.id]}
                  tone="blue"
                  off={!yes}
                  className="size-[30px] [&_svg]:size-[18px] max-[359px]:size-[26px]"
                />
              }
              trailing={<PickTick on={yes} />}
              onSelect={() => answer(one.id, !yes)}
            />
          )
        })}
      </PickRows>
      <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          disabled={save.isPending}
          onClick={() => setAt(cards.length - 1)}
        >
          Retour
        </Button>
        <Button
          size="lg"
          fullWidth
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Continuer
        </Button>
      </div>
    </>
  )
}
