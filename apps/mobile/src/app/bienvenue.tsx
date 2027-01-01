import { uploadErrorMessage } from '@capi/shared/import-errors'
import { welcomeOffersRecoveryKey } from '@capi/shared/security'
import {
  kindTakesStatement,
  previewNeedsReview,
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
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { dataKeyQuery, queryClient, useMe } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { importQuery } from '#/statements/queries'
import { useTheme } from '#/lib/theme'
import {
  takeWelcomeAtMonth,
  takeWelcomeBank,
  welcomeBack,
  welcomeCloses,
  welcomeOpens,
  welcomeWaits,
} from '#/lib/welcome'
import { toastFailed } from '#/ui/Toast'
import {
  anotherAccount,
  cancelStatement,
  confirmStatement,
  firstAccountId,
  readStatement,
  welcomeSummaryQuery,
} from '#/welcome/flow'
import { AccountsStep } from '#/welcome/AccountsStep'
import { AssistantSteps } from '#/welcome/AssistantSteps'
import { AddStep } from '#/welcome/AddStep'
import { EdgeSwipe } from '#/welcome/EdgeSwipe'
import { KeyStep } from '#/welcome/KeyStep'
import { BlueContext } from '#/welcome/ink'
import { Layer, OPENING, Screen } from '#/welcome/Stage'
import type { Origin } from '#/welcome/Stage'
import { MonthStep, ReadingStep, WaysStep } from '#/welcome/Steps'
import { AsideStep } from '#/welcome/GuideStep'
import { NeedsStep } from '#/welcome/NeedsStep'
import { WorthStep } from '#/welcome/WorthStep'
import { useWelcomeLeft } from '#/welcome/use-welcome-left'

/** The screens with the most on them: as high as they can, no scroll. */
const FULL: ReadonlySet<Step> = new Set(['ways', 'worth', 'needs', 'assistant'])

/** A screen kept as it was drawn, while the next one opens over it. */
interface Kept {
  turn: number
  node: ReactNode
}

/**
 * A new account's first screen (#1537), the web's four steps in the
 * owner's « Plein bleu » (2026-12-27): where the operations come from,
 * « Capi lit » (the import's preview), « Ton mois », « On garde quoi ? », « Tu as » (the other accounts of what
 * was kept, added one at a time), « Demande à ton IA » (#1910), and to end,
 * while none is kept, the recovery key (#1568, `KeyStep`). Every screen
 * opens as a circle from the key just touched; « Passer » leaves at once.
 */
export default function Welcome() {
  const theme = useTheme()
  const me = useMe().data
  const name = me?.name.trim().split(' ')[0]
  // The welcome ends on the recovery key while none was typed back (#1568).
  const withKey = welcomeOffersRecoveryKey(useQuery(dataKeyQuery).data)
  // Back from a statement confirmed elsewhere: « Ton mois » at once.
  // Back from the bank: « Tes comptes », the accounts found there.
  const [bankId, setBankId] = useState(takeWelcomeBank)
  const [shown, setShown] = useState<{ turn: number; step: Step }>(() => ({
    turn: 0,
    step: bankId ? 'accounts' : takeWelcomeAtMonth() ? 'month' : 'ways',
  }))
  /** The bank's other statements, confirmed one after the other. */
  const [queue, setQueue] = useState<ImportDetailDto[]>([])
  const [under, setUnder] = useState<Kept | null>(null)
  const [detail, setDetail] = useState<ImportDetailDto>()
  const [another, setAnother] = useState<WelcomeAccountKind>()
  const [busy, setBusy] = useState<'read' | 'confirm' | 'cancel' | null>(null)
  /** Accounts made for a statement then dropped: used by the next one. */
  const spare = useRef<Partial<Record<WelcomeAccountKind, string>>>({})
  const window = useWindowDimensions()
  const [room, setRoom] = useState({
    width: window.width,
    height: window.height,
    top: 0,
  })
  const origin = useRef<Origin | null>(null)
  const drawn = useRef<ReactNode>(null)
  const { step, turn } = shown
  /** Began with a typed balance: no « Ton mois » to go back to. */
  const [typed, setTyped] = useState(false)
  const [answers, setAnswers] = useState<DeckAnswers>({})
  const back: Step = another ? 'worth' : 'ways'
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
  /**
   * « Ton mois » after the first statement, « Tu as » after another
   * account: what Capi found is read afresh once anything was written.
   */
  const arrive = (next: Step) => {
    queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
    go(next)
  }

  /** The bank's statements, « Capi lit » for each; none left: `fallback`. */
  const readNext = (reads: ImportDetailDto[], fallback: Step) => {
    const next = reads.at(0)
    const rest = reads.slice(1)
    if (!next) return arrive(fallback)
    if (previewNeedsReview(next)) {
      // Something to decide: the statement's own page, which comes back.
      queryClient.setQueryData(importQuery(next.id).queryKey, next)
      welcomeWaits()
      leave()
      return router.push(`/import/${next.id}`)
    }
    setQueue(rest)
    setDetail(next)
    go('reading')
  }

  const take = async (kind?: WelcomeAccountKind, bank?: string) => {
    setBusy('read')
    try {
      const file = (await pickFiles('statements')).at(0)
      if (!file) return
      setAnother(kind)
      setDetail(undefined)
      go('reading')
      let accountId: string
      if (kind) {
        spare.current[kind] ??= (await anotherAccount(kind)).id
        accountId = spare.current[kind]
      } else accountId = await firstAccountId(bank)
      const result = await readStatement(file, accountId)
      if ('unknown' in result) {
        // Its columns are named in Relevés, where the format is kept.
        toastFailed('Format inconnu : ajoute-le dans Relevés')
        welcomeWaits()
        leave()
        return router.push('/import')
      }
      if (previewNeedsReview(result.read)) {
        // Something to decide: the statement's own page, never from here.
        queryClient.setQueryData(
          importQuery(result.read.id).queryKey,
          result.read,
        )
        welcomeWaits()
        leave()
        return router.push(`/import/${result.read.id}`)
      }
      setDetail(result.read)
    } catch (error) {
      haptic.refused()
      toastFailed(uploadErrorMessage(refusal(error)))
      setShown((now) =>
        now.step === 'reading' ? { turn: now.turn + 1, step: back } : now,
      )
    } finally {
      setBusy(null)
    }
  }

  const confirm = async () => {
    if (!detail) return
    setBusy('confirm')
    try {
      await confirmStatement(detail)
      haptic.done()
      // The account now holds its statement: the next one gets its own.
      if (another) spare.current[another] = undefined
      readNext(queue, another ? 'worth' : 'month')
    } catch {
      haptic.refused()
      toastFailed('Pas enregistré, réessaie')
    } finally {
      setBusy(null)
    }
  }

  const cancel = async () => {
    if (!detail) return
    setBusy('cancel')
    try {
      await cancelStatement(detail)
    } catch {
      // Left pending: Relevés offers to take it up again or drop it.
    } finally {
      setBusy(null)
      if (queue.length > 0) readNext(queue, back)
      else {
        setDetail(undefined)
        go(back)
      }
    }
  }

  const swipeBack = () => {
    const before = busy ? null : welcomeStepBefore(step, another, !typed)
    if (!before) return
    haptic.key()
    go(before)
  }

  const blue = step !== 'month' && step !== 'worth'
  const node = (
    <BlueContext value={blue}>
      <Screen
        step={welcomeDot(step, another !== undefined)}
        full={FULL.has(step)}
        onSkip={() => {
          tellLeft()
          leave()
        }}
      >
        {step === 'ways' && (
          <WaysStep
            name={name}
            onStatement={() => go('guide')}
            onBalance={() => {
              setAnother(undefined)
              go('balance')
            }}
            onBank={() => go('bank')}
            onExample={() => router.push('/demo')}
          />
        )}
        <AsideStep
          step={step}
          reading={busy === 'read'}
          onFile={(bank) => void take(undefined, bank)}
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
            onReads={(reads) => readNext(reads, 'month')}
            onBack={() => go('ways')}
          />
        )}
        <AddStep
          step={step}
          kind={another}
          reading={busy === 'read'}
          onFile={() => void take(another)}
          onDone={() => {
            if (!another) setTyped(true)
            arrive(another ? 'worth' : 'needs')
          }}
          onGo={go}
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
        {step === 'month' && <MonthStep onDone={() => go('needs')} />}
        {step === 'needs' && (
          <NeedsStep
            answers={answers}
            onAnswers={setAnswers}
            month={!typed}
            onBack={() => go('month')}
            onDone={() => go('worth')}
          />
        )}
        {step === 'worth' && (
          <WorthStep
            onKind={(kind) => {
              setAnother(kind)
              go(kindTakesStatement(kind) ? 'another' : 'balance')
            }}
            onBack={() => go('needs')}
            onDone={() => go('assistant')}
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
      <EdgeSwipe onBack={swipeBack} />
    </View>
  )
}
