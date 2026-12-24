import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Check,
  ChevronRight,
  History,
  Mail,
  WandSparkles,
} from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard } from 'react-native'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { formatWholeEuros } from '@capi/shared/money'
import { monthPart } from '@capi/shared/reserves'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { AmountStepper } from '#/budget/AmountStepper'
import { PanelPage } from '#/budget/PanelPage'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { reservesQuery, setMonthly, setShare } from '#/reserves/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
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
 * aside each month, then what each reserve gets of it. A row turns to that
 * reserve's part, a page of the same panel; `?reserve=` opens straight on
 * it. Each amount is saved on its own.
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

function Monthly({ plan, first }: { plan: ReservesDto; first?: string }) {
  // Opened on a reserve, the panel is that reserve's alone.
  const alone = plan.reserves.find((r) => r.envelopeId === first)
  const [openId, setOpenId] = useState(alone?.envelopeId ?? null)
  const reserve = plan.reserves.find((r) => r.envelopeId === openId)
  const [month, setMonth] = useState(typed(plan.monthlyCents ?? 0))
  const [share, setShareText] = useState(typed(alone?.plannedCents ?? 0))
  const letGo = useUnsaved(
    reserve
      ? share !== typed(reserve.plannedCents)
      : month !== typed(plan.monthlyCents ?? 0),
  )
  const close = () => {
    letGo()
    router.back()
  }
  const toMonth = () => {
    Keyboard.dismiss()
    setOpenId(null)
  }
  const open = (next: ReserveDto) => {
    haptic.open()
    Keyboard.dismiss()
    setShareText(typed(next.plannedCents))
    setOpenId(next.envelopeId)
  }
  return (
    <>
      <PanelPages step={reserve ? 1 : 0} onStep={() => undefined} locked>
        <PanelPage title="Chaque mois" foot={FOOT}>
          {!alone && (
            <>
              <AmountStepper
                label="Mis de côté chaque mois"
                value={month}
                stepCents={MONTH_STEP_CENTS}
                error={null}
                autoFocus={false}
                onChange={setMonth}
              />
              <Shares reserves={plan.reserves} onOpen={open} />
            </>
          )}
        </PanelPage>
        <SharePage
          reserve={reserve}
          value={share}
          back={
            alone ? undefined : { label: 'Retour au mois', onPress: toMonth }
          }
          onChange={setShareText}
          onEnvelope={(envelopeId) => {
            haptic.open()
            close()
            router.push(`/envelopes/${envelopeId}`)
          }}
        />
      </PanelPages>
      {reserve ? (
        <ShareDock
          reserve={reserve}
          value={share}
          onSaved={alone ? close : toMonth}
        />
      ) : (
        <MonthDock plan={plan} value={month} onSaved={close} />
      )}
    </>
  )
}

/** The room under a page for the two keys docked over it. */
const FOOT = 150

/** A reserve's part of each month, the panel's second page. */
function SharePage({
  reserve,
  value,
  back,
  onChange,
  onEnvelope,
}: {
  reserve: ReserveDto | undefined
  value: string
  back: { label: string; onPress: () => void } | undefined
  onChange: (value: string) => void
  onEnvelope: (envelopeId: string) => void
}) {
  const theme = useTheme()
  if (!reserve) return <PanelPage title="">{null}</PanelPage>
  return (
    <PanelPage
      title={reserve.name}
      leading={
        <Disc
          icon={categoryIcon(reserve.icon ?? 'piggy-bank')}
          color={reserve.color ?? theme.primary}
        />
      }
      back={back}
      foot={FOOT}
    >
      <AmountStepper
        label={`Ce que ${reserve.name} reçoit chaque mois`}
        value={value}
        stepCents={SHARE_STEP_CENTS}
        error={null}
        autoFocus={false}
        onChange={onChange}
      />
      <Button
        kind="quiet"
        icon={Mail}
        label="Voir l’enveloppe"
        onPress={() => onEnvelope(reserve.envelopeId)}
      />
    </PanelPage>
  )
}

function Failure({ children }: { children: string | undefined }) {
  const theme = useTheme()
  if (!children) return null
  return (
    <T
      size={16.5}
      color={theme.destructive}
      accessibilityLiveRegion="polite"
      style={{ textAlign: 'center' }}
    >
      {children}
    </T>
  )
}

/** The height of a second key and its gap, left under the keyboard. */
const SECOND = 62

/**
 * The month's keys: « Mois dernier » clears the owner's amount, the plan
 * then follows what was moved to savings in the last complete month.
 */
function MonthDock({
  plan,
  value,
  onSaved,
}: {
  plan: ReservesDto
  value: string
  onSaved: () => void
}) {
  const { busy, failure, run } = useSave()
  const cents = parseEurosToCents(value)
  const moved = plan.lastMoved?.movedCents ?? 0
  const save = (next: number | null) =>
    run(
      () => setMonthly(next),
      () => {
        toast({ text: 'Plan enregistré' })
        onSaved()
      },
    )
  return (
    <KeyboardDock sunk={SECOND}>
      <Failure>{failure}</Failure>
      <Button
        icon={Check}
        label="Enregistrer"
        busy={busy}
        disabled={cents === null || cents <= 0}
        onPress={() => void save(cents)}
      />
      {plan.monthlyIsTarget && moved > 0 && (
        <Button
          kind="quiet"
          icon={History}
          label={`Mois dernier · ${formatWholeEuros(moved)}`}
          disabled={busy}
          onPress={() => void save(null)}
        />
      )}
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
}: {
  reserve: ReserveDto
  value: string
  onSaved: () => void
}) {
  const { busy, failure, run } = useSave()
  const cents = parseEurosToCents(value)
  const save = (next: number | null) =>
    run(() => setShare(reserve.envelopeId, next), onSaved)
  return (
    <KeyboardDock sunk={reserve.shareIsOwn ? SECOND : 0}>
      <Failure>{failure}</Failure>
      <Button
        icon={Check}
        label="Enregistrer"
        busy={busy}
        disabled={cents === null || cents < 0}
        onPress={() => void save(cents)}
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

/** What each reserve gets of the month, a tile each in one card. */
function Shares({
  reserves,
  onOpen,
}: {
  reserves: readonly ReserveDto[]
  onOpen: (reserve: ReserveDto) => void
}) {
  const theme = useTheme()
  if (reserves.length === 0) return null
  return (
    <Card style={{ padding: 6, gap: 3 }}>
      {reserves.map((reserve) => {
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
              paddingHorizontal: 9,
              paddingVertical: 8,
              borderRadius: 20,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Disc
              icon={categoryIcon(reserve.icon ?? 'piggy-bank')}
              color={reserve.color ?? theme.primary}
            />
            <T size={18} numberOfLines={2} style={{ flex: 1 }}>
              {reserve.name}
            </T>
            {part === null ? (
              <Check size={18} color={theme.muted} strokeWidth={2.6} />
            ) : (
              <T size={17} color={theme.muted} tabular>
                {part}
              </T>
            )}
            <ChevronRight size={18} color={theme.muted} />
          </Press>
        )
      })}
    </Card>
  )
}
