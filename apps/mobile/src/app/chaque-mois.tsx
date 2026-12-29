import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Check,
  ChevronRight,
  History,
  Mail,
  PiggyBank,
  WandSparkles,
} from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, View } from 'react-native'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { reserveFacts } from '@capi/shared/panel-facts'
import { lastMonth, monthPart } from '@capi/shared/reserves'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { AmountShortcut } from '#/amount/AmountShortcut'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import { StepAmount } from '#/amount/StepAmount'
import { envelopeBadge } from '#/envelopes/badge'
import { PanelNote } from '#/envelopes/PanelNote'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { reservesQuery, setMonthly, setShare } from '#/reserves/queries'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Press } from '#/ui/Press'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const MONTH_STEP_CENTS = 50_00
const SHARE_STEP_CENTS = 10_00

/**
 * « Chaque mois » (#996, #1075; one half panel since #1274): the amount put
 * aside each month, then what each reserve gets of it, on one card (#1633).
 * A row turns to that reserve's part, a page of the same panel; `?reserve=`
 * opens straight on it. Each amount is saved on its own.
 */
export default function MonthlyPanel() {
  const { reserve } = useLocalSearchParams<{ reserve?: string }>()
  const plan = useQuery(reservesQuery)
  return (
    <Sheet>
      {plan.data ? (
        <Monthly plan={plan.data} first={reserve} />
      ) : (
        plan.isError && (
          <LoadError
            error={plan.error}
            busy={plan.isFetching}
            onRetry={() => void plan.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

const typed = (cents: number) => centsToInput(Math.max(cents, 0))

/** One amount of the panel being saved, and why it was not. */
function useSave() {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  async function run(send: () => Promise<void>, then: () => void) {
    setBusy(true)
    setFailure(undefined)
    try {
      await send()
      haptic.done()
      then()
    } catch (error) {
      haptic.refused()
      setFailure(saveFailure(error))
    } finally {
      setBusy(false)
    }
  }
  return { busy, failure, run }
}

/** What the panel opens on; opened on a reserve, it is that one's alone. */
function opening(plan: ReservesDto, first: string | undefined) {
  const alone = plan.reserves.find((r) => r.envelopeId === first)
  return {
    alone,
    month: typed(plan.monthlyCents ?? 0),
    share: typed(alone?.plannedCents ?? 0),
  }
}

function Monthly({ plan, first }: { plan: ReservesDto; first?: string }) {
  const { alone, ...start } = opening(plan, first)
  // Kept while its page slides away.
  const [openId, setOpenId] = useState(alone?.envelopeId ?? null)
  const reserve = plan.reserves.find((r) => r.envelopeId === openId)
  const [step, setStep] = useState(alone ? 1 : 0)
  const [month, setMonth] = useState(start.month)
  /** « Mois dernier »: the plan follows it again once saved. */
  const [followed, setFollowed] = useState(false)
  const [share, setShareText] = useState(start.share)
  const letGo = useUnsaved(
    step === 1
      ? share !== typed(reserve?.plannedCents ?? 0)
      : followed || month !== start.month,
  )
  const close = () => {
    letGo()
    router.back()
  }
  const toMonth = () => {
    Keyboard.dismiss()
    setStep(0)
  }
  const open = (next: ReserveDto) => {
    haptic.open()
    Keyboard.dismiss()
    setShareText(typed(next.plannedCents))
    setOpenId(next.envelopeId)
    setStep(1)
  }
  return (
    <>
      <PanelPages step={step} onStep={() => undefined} locked>
        {alone ? (
          <View />
        ) : (
          <MonthPage
            plan={plan}
            value={month}
            onChange={(text, follows) => {
              setMonth(text)
              setFollowed(follows)
            }}
            onOpen={open}
          />
        )}
        {reserve ? (
          <SharePage
            reserve={reserve}
            value={share}
            onBack={alone ? undefined : toMonth}
            onChange={setShareText}
          />
        ) : (
          <View />
        )}
      </PanelPages>
      {step === 1 && reserve ? (
        <ShareDock
          reserve={reserve}
          value={share}
          onSaved={alone ? close : toMonth}
          onEnvelope={() => {
            haptic.open()
            close()
            router.push(`/envelopes/${reserve.envelopeId}`)
          }}
        />
      ) : (
        <MonthDock value={followed ? null : month} onSaved={close} />
      )}
    </>
  )
}

const GESTURE = 'Chaque mois'

/** The month's amount and its parts, the panel's first page. */
function MonthPage({
  plan,
  value,
  onChange,
  onOpen,
}: {
  plan: ReservesDto
  value: string
  /** `follows`: it is last month's, not an amount of the owner's. */
  onChange: (value: string, follows: boolean) => void
  onOpen: (reserve: ReserveDto) => void
}) {
  const theme = useTheme()
  const last = lastMonth(plan)
  return (
    <MoneyPage foot={110}>
      <MoneyCard
        badge={{ icon: PiggyBank, color: theme.primary }}
        name="Réserves"
        gesture={GESTURE}
        rows={<Shares reserves={plan.reserves} onOpen={onOpen} />}
      >
        <StepAmount
          label="Mis de côté chaque mois"
          value={value}
          stepCents={MONTH_STEP_CENTS}
          minCents={MONTH_STEP_CENTS}
          onChange={(text) => onChange(text, false)}
        />
        {last && (
          <AmountShortcut
            label={last.label}
            icon={History}
            onPress={() => onChange(typed(last.cents), true)}
          />
        )}
      </MoneyCard>
    </MoneyPage>
  )
}

/** A reserve's part of each month, the panel's second page. */
function SharePage({
  reserve,
  value,
  onBack,
  onChange,
}: {
  reserve: ReserveDto
  value: string
  onBack: (() => void) | undefined
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <MoneyPage foot={220}>
      <MoneyCard
        badge={envelopeBadge(reserve, theme)}
        name={reserve.name}
        gesture={GESTURE}
        facts={reserveFacts(reserve)}
        onBack={onBack}
      >
        <StepAmount
          label={`Ce que ${reserve.name} reçoit chaque mois`}
          value={value}
          stepCents={SHARE_STEP_CENTS}
          onChange={onChange}
        />
      </MoneyCard>
    </MoneyPage>
  )
}

/** The height of a second key and its gap, left under the keyboard. */
const SECOND = 62

/** Saves the month's amount; null, the plan follows last month's again. */
function MonthDock({
  value,
  onSaved,
}: {
  value: string | null
  onSaved: () => void
}) {
  const { busy, failure, run } = useSave()
  const cents = value === null ? null : parseEurosToCents(value)
  return (
    <KeyboardDock>
      <PanelNote>{failure}</PanelNote>
      <Button
        icon={Check}
        label="Enregistrer"
        busy={busy}
        disabled={value !== null && (cents === null || cents <= 0)}
        onPress={() =>
          void run(
            () => setMonthly(cents),
            () => {
              toast({ text: 'Plan enregistré' })
              onSaved()
            },
          )
        }
      />
    </KeyboardDock>
  )
}

/**
 * A part's keys: « Automatique » gives the choice back to the plan (its
 * pace to its date, or what flows down to it).
 */
function ShareDock({
  reserve,
  value,
  onSaved,
  onEnvelope,
}: {
  reserve: ReserveDto
  value: string
  onSaved: () => void
  onEnvelope: () => void
}) {
  const { busy, failure, run } = useSave()
  const cents = parseEurosToCents(value)
  const save = (next: number | null) =>
    run(() => setShare(reserve.envelopeId, next), onSaved)
  return (
    <KeyboardDock sunk={reserve.shareIsOwn ? 2 * SECOND : SECOND}>
      <PanelNote>{failure}</PanelNote>
      <Button
        icon={Check}
        label="Enregistrer"
        busy={busy}
        disabled={cents === null || cents < 0}
        onPress={() => void save(cents)}
      />
      <Button
        kind="quiet"
        icon={Mail}
        label="Voir l’enveloppe"
        disabled={busy}
        onPress={onEnvelope}
      />
      {reserve.shareIsOwn && (
        <Button
          kind="quiet"
          icon={WandSparkles}
          label="Automatique"
          disabled={busy}
          onPress={() => void save(null)}
        />
      )}
    </KeyboardDock>
  )
}

/** What each reserve gets of the month, a row each at the card's foot. */
function Shares({
  reserves,
  onOpen,
}: {
  reserves: readonly ReserveDto[]
  onOpen: (reserve: ReserveDto) => void
}) {
  const theme = useTheme()
  return reserves.map((reserve) => {
    const part = monthPart(reserve)
    return (
      <Press
        key={reserve.envelopeId}
        sink={0.98}
        accessibilityLabel={`${reserve.name}, ${part ?? 'plein'}, régler sa part`}
        onPress={() => onOpen(reserve)}
        style={{
          minHeight: 56,
          gap: 12,
          paddingHorizontal: 6,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc {...envelopeBadge(reserve, theme)} />
        <T size={18} numberOfLines={2} style={{ flex: 1 }}>
          {reserve.name}
        </T>
        {part === null ? (
          <Check size={18} color={theme.muted} strokeWidth={2.6} />
        ) : (
          <T size={17.5} weight={600} tabular>
            {part}
          </T>
        )}
        <ChevronRight size={18} color={theme.muted} />
      </Press>
    )
  })
}
