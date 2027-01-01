import { welcomeOffersRecoveryKey } from '@capi/shared/security'
import {
  welcomeAddStep,
  welcomeDot,
  welcomeStepBefore,
} from '@capi/shared/welcome'
import type { DeckAnswers } from '@capi/shared/welcome-deck'
import type {
  WelcomeAccountKind,
  WelcomeStep as Step,
} from '@capi/shared/welcome'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { haptic } from '#/lib/haptics'
import { GuidedDemo } from '#/demo'
import { dataKeyQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import {
  takeWelcomeAtMonth,
  takeWelcomeBank,
  welcomeBack,
  welcomeCloses,
  welcomeOpens,
  welcomeReached,
  welcomeReachedAt,
} from '#/lib/welcome'
import { AccountSteps } from '#/welcome/AccountSteps'
import { AccountsStep } from '#/welcome/AccountsStep'
import { AssistantSteps } from '#/welcome/AssistantSteps'
import { AddStep } from '#/welcome/AddStep'
import type { AddTrail } from '#/crypto/add/AddCrypto'
import { EdgeSwipe } from '#/welcome/EdgeSwipe'
import { KeyStep } from '#/welcome/KeyStep'
import { BlueContext } from '#/welcome/ink'
import { Layer, OPENING, Screen } from '#/welcome/Stage'
import type { Origin } from '#/welcome/Stage'
import { MonthStep, ReadingStep } from '#/welcome/Steps'
import { AsideStep } from '#/welcome/GuideStep'
import type { NamedAccount } from '#/welcome/NameStep'
import { NeedsStep } from '#/welcome/NeedsStep'
import { WorthKeys } from '#/welcome/WorthStep'
import { useStatements } from '#/welcome/use-statements'
import { useWelcomeLeft } from '#/welcome/use-welcome-left'

/** The screens with the most on them: as high as they can, no scroll. */
const FULL: ReadonlySet<Step> = new Set(['worth', 'needs', 'assistant'])

/** A screen kept as it was drawn, while the next one opens over it. */
interface Kept {
  turn: number
  node: ReactNode
}

/**
 * Where the welcome opens: « Tes comptes » back from the bank, « Ton mois »
 * back from a statement confirmed elsewhere, else where it was left.
 */
const opensAt = (bankId: string | null): Step =>
  bankId
    ? 'accounts'
    : takeWelcomeAtMonth()
      ? 'month'
      : (welcomeReachedAt() ?? 'demo')

/**
 * A new account's first screen (#1537), the web's four steps in the
 * owner's « Plein bleu » (2026-12-27) and his order (2027-01-01): the demo,
 * which plays at once and can be passed (`GuidedDemo`), « On garde quoi ? »,
 * then every account from one screen, « Tu as » (`WorthStep`): a statement
 * goes through « Capi lit » (the import's preview), and the first one tells
 * « Ton mois ». To end, « Demande à ton IA » (#1910) and, while none is
 * kept, the recovery key (#1568, `KeyStep`). Every screen opens as a circle
 * from the key just touched; « Passer » leaves at once.
 */
export default function Welcome() {
  const theme = useTheme()
  // The welcome ends on the recovery key while none was typed back (#1568).
  const withKey = welcomeOffersRecoveryKey(useQuery(dataKeyQuery).data)
  /** Back from the bank: the one whose accounts are shown. */
  const [bankId, setBankId] = useState(takeWelcomeBank)
  const [shown, setShown] = useState<{ turn: number; step: Step }>(() => ({
    turn: 0,
    step: opensAt(bankId),
  }))
  const [under, setUnder] = useState<Kept | null>(null)
  /** The kind of the account being added; none for a checking account. */
  const [another, setAnother] = useState<WelcomeAccountKind>()
  /** The account whose name is being changed. */
  const [naming, setNaming] = useState<NamedAccount>()
  /** The screens of « Ajouter des cryptos », inside one step (#1954). */
  const [trail, setTrail] = useState<AddTrail | null>(null)
  const window = useWindowDimensions()
  const [room, setRoom] = useState({
    width: window.width,
    height: window.height,
    top: 0,
  })
  const origin = useRef<Origin | null>(null)
  const drawn = useRef<ReactNode>(null)
  const { step, turn } = shown
  /** « Ton mois » was told: it follows the first statement only. */
  const [told, setTold] = useState(false)
  /** What is kept was chosen and saved, here or before it was left. */
  const [chosen, setChosen] = useState(step !== 'demo' && step !== 'needs')
  const [answers, setAnswers] = useState<DeckAnswers>({})
  const tellLeft = useWelcomeLeft(step)

  // While it is on screen nothing is offered over it (the recovery key
  // waits for the home screen, #1568).
  useEffect(() => {
    welcomeOpens()
    return welcomeCloses
  }, [])

  // The screen under the one that opens goes once the circle has grown.
  useEffect(() => {
    if (!under) return
    const done = setTimeout(() => setUnder(null), OPENING + 80)
    return () => clearTimeout(done)
  }, [under])

  const go = (next: Step) => {
    setUnder({ turn, node: drawn.current })
    setShown({ turn: turn + 1, step: next })
  }
  const leave = () => router.back()
  const skip = () => {
    tellLeft()
    leave()
  }
  const statements = useStatements({
    another,
    told,
    go,
    failed: (next) =>
      setShown((now) =>
        now.step === 'reading' ? { turn: now.turn + 1, step: next } : now,
      ),
    leave,
  })
  const { detail, busy, take, confirm, cancel } = statements

  const swipeBack = () => {
    if (trail) {
      haptic.key()
      return trail.back()
    }
    const before = busy ? null : welcomeStepBefore(step, another)
    if (!before) return
    haptic.key()
    go(before)
  }

  const blue = step !== 'month' && step !== 'worth'
  const node = (
    <BlueContext value={blue}>
      {step === 'demo' ? (
        <GuidedDemo
          onSkip={skip}
          onLeave={() => {
            welcomeReached('needs')
            go('needs')
          }}
        />
      ) : (
        <Screen
          step={welcomeDot(step)}
          full={FULL.has(step)}
          turn={trail?.depth}
          foot={step === 'worth' && <WorthKeys onGo={go} />}
          onSkip={skip}
        >
          {step === 'needs' && (
            <NeedsStep
              answers={answers}
              onAnswers={setAnswers}
              chosen={chosen}
              onBack={() => go('demo')}
              onDone={() => {
                setChosen(true)
                welcomeReached('worth')
                go('worth')
              }}
            />
          )}
          <AccountSteps
            step={step}
            naming={naming}
            onAdd={(kind) => {
              setAnother(kind === 'checking' ? undefined : kind)
              go(welcomeAddStep(kind))
            }}
            onName={(account) => {
              setNaming(account)
              go('name')
            }}
            onGo={go}
          />
          <AsideStep
            step={step}
            reading={busy === 'read'}
            onFile={(bank) => void take(bank)}
            onLinked={(id) => {
              // The app stayed open behind the bank's sheet: no wait left.
              welcomeBack(false)
              setBankId(id)
              go('accounts')
            }}
            onBack={() => go('ways')}
          />
          {step === 'accounts' && bankId && (
            <AccountsStep
              bankId={bankId}
              onReads={statements.readAll}
              onBack={() => go('ways')}
            />
          )}
          <AddStep
            step={step}
            kind={another}
            reading={busy === 'read'}
            onFile={() => void take()}
            onDone={() => statements.arrive('worth')}
            onGo={go}
            onTrail={setTrail}
          />
          {step === 'reading' && (
            <ReadingStep
              detail={detail}
              confirming={busy === 'confirm'}
              cancelling={busy === 'cancel'}
              onConfirm={() => void confirm()}
              onCancel={() => void cancel()}
            />
          )}
          {step === 'month' && (
            <MonthStep
              onDone={() => {
                setTold(true)
                go('worth')
              }}
            />
          )}
          <AssistantSteps
            step={step}
            last={!withKey}
            onGo={go}
            onDone={withKey ? () => go('key') : leave}
          />
          {step === 'key' && <KeyStep onDone={leave} />}
        </Screen>
      )}
    </BlueContext>
  )
  drawn.current = node

  return (
    <View
      style={{ flex: 1, backgroundColor: theme.primary }}
      // Where the finger is: the next screen opens from there.
      onStartShouldSetResponderCapture={({ nativeEvent }) => {
        origin.current = {
          x: nativeEvent.pageX,
          y: nativeEvent.pageY - room.top,
        }
        return false
      }}
      onLayout={({ nativeEvent: { layout } }) =>
        setRoom({ width: layout.width, height: layout.height, top: layout.y })
      }
    >
      {under && (
        <Layer key={under.turn} origin={null} {...room}>
          {under.node}
        </Layer>
      )}
      <Layer key={turn} origin={turn === 0 ? null : origin.current} {...room}>
        {node}
      </Layer>
      {/* The demo has a swipe of its own, from a gesture to the one before. */}
      {step !== 'demo' && <EdgeSwipe onBack={swipeBack} />}
    </View>
  )
}
