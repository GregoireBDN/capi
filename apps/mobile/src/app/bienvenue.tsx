import { uploadErrorMessage } from '@capi/shared/import-errors'
import { previewNeedsReview } from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { queryClient, useMe } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { importQuery } from '#/statements/queries'
import { useTheme } from '#/lib/theme'
import {
  takeWelcomeAtMonth,
  takeWelcomeBank,
  welcomeBack,
  welcomeWaits,
} from '#/lib/welcome'
import { toast } from '#/ui/Toast'
import {
  anotherAccount,
  cancelStatement,
  confirmStatement,
  firstAccountId,
  readStatement,
  welcomeSummaryQuery,
} from '#/welcome/flow'
import { AccountsStep } from '#/welcome/AccountsStep'
import { BankStep } from '#/welcome/BankStep'
import { BlueContext } from '#/welcome/ink'
import { Layer, OPENING, Screen } from '#/welcome/Stage'
import type { Origin } from '#/welcome/Stage'
import {
  AnotherStep,
  BalanceStep,
  MonthStep,
  NeedsStep,
  ReadingStep,
  WaysStep,
} from '#/welcome/Steps'

type Step =
  | 'ways'
  | 'bank'
  | 'accounts'
  | 'another'
  | 'balance'
  | 'reading'
  | 'month'
  | 'needs'

/** Where each screen is of the four steps (the dots). */
const STEP_NUMBER: Record<Step, 1 | 2 | 3 | 4> = {
  ways: 1,
  bank: 1,
  accounts: 1,
  balance: 1,
  reading: 2,
  month: 3,
  another: 3,
  needs: 4,
}

/**
 * The screen a swipe from the left edge goes back to (the owner,
 * 2026-12-28: it closed the whole welcome); null where there is none, or
 * where a key decides (« Capi lit », « Ton mois »).
 */
function stepBefore(step: Step, another: boolean): Step | null {
  if (step === 'bank' || step === 'accounts') return 'ways'
  if (step === 'balance') return another ? 'another' : 'ways'
  if (step === 'another' || step === 'needs') return 'month'
  return null
}

/** How far the finger goes for it to count. */
const SWIPE = 50

/** A screen kept as it was drawn, while the next one opens over it. */
interface Kept {
  turn: number
  node: ReactNode
}

/**
 * A new account's first screen (#1537), the web's four steps in the
 * owner's « Plein bleu » (2026-12-27): where the operations come from,
 * « Capi lit » (the import's preview), « Ton mois » on the pale page (where
 * the other accounts are added), then « On garde quoi ? ». Every screen
 * opens as a circle from the key just touched; « Passer » leaves at once.
 */
export default function Welcome() {
  const theme = useTheme()
  const name = useMe().data?.name.trim().split(' ')[0]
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
  const back: Step = another ? 'month' : 'ways'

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
  /** « Ton mois » is read afresh after anything was written. */
  const toMonth = () => {
    queryClient.removeQueries({ queryKey: welcomeSummaryQuery.queryKey })
    go('month')
  }

  /** The bank's statements, « Capi lit » for each; none left: `fallback`. */
  const readNext = (reads: ImportDetailDto[], fallback: Step) => {
    const next = reads.at(0)
    const rest = reads.slice(1)
    if (!next) return fallback === 'month' ? toMonth() : go(fallback)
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

  const take = async (kind?: WelcomeAccountKind) => {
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
      } else accountId = await firstAccountId()
      const result = await readStatement(file, accountId)
      if ('unknown' in result) {
        // Its columns are named in Relevés, where the format is kept.
        toast({ text: 'Format inconnu : ajoute-le dans Relevés' })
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
      toast({ text: uploadErrorMessage(refusal(error)) })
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
      readNext(queue, 'month')
    } catch {
      haptic.refused()
      toast({ text: 'Pas enregistré, réessaie' })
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

  const before = busy ? null : stepBefore(step, another !== undefined)
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX(12)
    .failOffsetY([-20, 20])
    .onEnd((event) => {
      if (event.translationX < SWIPE || !before) return
      haptic.key()
      go(before)
    })

  const blue = step !== 'month'
  const node = (
    <BlueContext value={blue}>
      <Screen
        step={another && step !== 'needs' ? 3 : STEP_NUMBER[step]}
        onSkip={leave}
      >
        {step === 'ways' && (
          <WaysStep
            name={name}
            reading={busy === 'read'}
            onFile={() => void take()}
            onBalance={() => {
              setAnother(undefined)
              go('balance')
            }}
            onBank={() => go('bank')}
          />
        )}
        {step === 'bank' && (
          <BankStep
            onLinked={(id) => {
              // The app stayed open behind the bank's sheet: no wait left.
              welcomeBack(false)
              setBankId(id)
              go('accounts')
            }}
            onBack={() => go('ways')}
          />
        )}
        {step === 'accounts' && bankId && (
          <AccountsStep
            bankId={bankId}
            onReads={(reads) => readNext(reads, 'month')}
            onBack={() => go('ways')}
          />
        )}
        {step === 'another' && (
          <AnotherStep
            reading={busy === 'read'}
            onFile={(kind) => void take(kind)}
            onBalance={(kind) => {
              setAnother(kind)
              go('balance')
            }}
            onBack={() => go('month')}
          />
        )}
        {step === 'balance' && (
          <BalanceStep
            another={another}
            onDone={toMonth}
            onBack={() => go(another ? 'another' : 'ways')}
          />
        )}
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
          <MonthStep onAdd={() => go('another')} onDone={() => go('needs')} />
        )}
        {step === 'needs' && (
          <NeedsStep
            summary={queryClient.getQueryData(welcomeSummaryQuery.queryKey)}
            onDone={leave}
          />
        )}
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
      <GestureDetector gesture={swipe}>
        <View
          collapsable={false}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 22,
          }}
        />
      </GestureDetector>
    </View>
  )
}
