import { router, useLocalSearchParams } from 'expo-router'
import {
  CalendarDays,
  Coins,
  ListChecks,
  Pencil,
  Shapes,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { STEP_LABELS, TITLES } from '@capi/shared/envelope-steps'
import type { Step } from '@capi/shared/envelope-steps'
import { PanelPage } from '#/budget/PanelPage'
import {
  NameStep,
  ReviewStep,
  StartStep,
  TargetStep,
  WhatStep,
  WhenStep,
} from '#/envelopes/create/Steps'
import { useNewEnvelope } from '#/envelopes/create/use-new-envelope'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { createEnvelope } from '#/reserves/queries'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { StepDock } from '#/ui/StepDock'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const ICONS: Record<Step, LucideIcon> = {
  what: Shapes,
  name: Pencil,
  amount: Coins,
  when: CalendarDays,
  start: Wallet,
  review: ListChecks,
}

/** The room the step bar takes at the panel's foot. */
const FOOT = 130

/**
 * « Nouvelle enveloppe » (#428, « B. Modèle d'abord »), a half panel whose
 * pages are its steps: what it is for (a template), its name and icon, a
 * target or none, for when and what that means each month, what is already
 * set aside (no money moves), then a recap whose lines go back to their
 * step. `?account=` is the account it was started from. Once created, its
 * page opens.
 */
export default function NewEnvelopePanel() {
  const theme = useTheme()
  const { account } = useLocalSearchParams<{ account?: string }>()
  const envelope = useNewEnvelope(account)
  const { steps, errors, draft } = envelope
  const [at, setAt] = useState<Step>('what')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const letGo = useUnsaved(draft.template !== null && !busy)
  const index = Math.max(steps.indexOf(at), 0)
  const step = steps[index]
  // Nothing goes on before a template is picked.
  const missing =
    step === 'what' ? draft.template === null : errors[step] !== undefined

  function turn(to: number) {
    haptic.open()
    setTried(false)
    setFailure(undefined)
    setAt(steps[to])
  }

  async function create() {
    setBusy(true)
    setFailure(undefined)
    try {
      const created = await createEnvelope(envelope.body)
      haptic.done()
      toast({ text: `Enveloppe créée · ${created.name}` })
      letGo()
      router.back()
      router.push(`/envelopes/${created.id}`)
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
      setBusy(false)
    }
  }

  function next() {
    setTried(true)
    if (missing) return haptic.refused()
    if (index === steps.length - 1) return void create()
    turn(index + 1)
  }

  const pages: Record<Step, ReactNode> = {
    what: <WhatStep envelope={envelope} onPicked={() => turn(1)} />,
    name: <NameStep envelope={envelope} />,
    amount: <TargetStep envelope={envelope} />,
    when: <WhenStep envelope={envelope} />,
    start: (
      <StartStep
        envelope={envelope}
        refused={tried && errors.start !== undefined}
      />
    ),
    review: <ReviewStep envelope={envelope} onEdit={setAt} />,
  }
  const said = failure ?? (tried && step !== 'what' ? errors[step] : undefined)

  return (
    <Sheet>
      <PanelPages step={index} onStep={turn} locked={missing}>
        {steps.map((own) =>
          // Only the page in sight: a field out of sight pulls the pager.
          own === step ? (
            <PanelPage key={own} title={TITLES[own]} foot={FOOT}>
              {pages[own]}
            </PanelPage>
          ) : (
            <View key={own} />
          ),
        )}
      </PanelPages>
      <StepDock
        steps={steps.map((own) => ({
          label: STEP_LABELS[own],
          icon: ICONS[own],
        }))}
        step={index}
        ready={!missing}
        busy={busy}
        doneLabel="Créer"
        above={
          said && (
            <T
              size={16.5}
              color={theme.destructive}
              accessibilityLiveRegion="polite"
              style={{ textAlign: 'center' }}
            >
              {said}
            </T>
          )
        }
        onStep={turn}
        onNext={next}
      />
    </Sheet>
  )
}
