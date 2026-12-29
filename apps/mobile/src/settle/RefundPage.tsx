import { beforeTitle, monthWord } from '@capi/shared/calendar'
import { refundParts } from '@capi/shared/transfer-recap'
import type { RecapLine, TransferRecap } from '@capi/shared/transfer-recap'
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Landmark,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { pale, useTheme } from '#/lib/theme'
import { signedCents } from '#/owed/format'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { Hint } from './Parts'
import { PanelPage } from '#/ui/PanelPage'

interface Group {
  key: string
  title: string
  lines: RecapLine[]
  sign: 1 | -1
}

/** What happened since the start, in the order it is read. */
function groupsOf(recap: TransferRecap, name: string): Group[] {
  const groups: Group[] = [
    { key: 'theirs', title: `Payé pour ${name}`, lines: recap.theirs, sign: 1 },
    { key: 'mine', title: `Payé par ${name}`, lines: recap.mine, sign: -1 },
    {
      key: 'their-payments',
      title: 'Déjà remboursé',
      lines: recap.theirPayments,
      sign: -1,
    },
    {
      key: 'my-payments',
      title: `Déjà remboursé à ${name}`,
      lines: recap.myPayments,
      sign: 1,
    },
  ]
  return groups.filter((group) => group.lines.length > 0)
}

/**
 * « Voir le remboursement » (#1178, the owner's « Le fil », 2026-12-19):
 * one step per period, before the month, the month, the charges to come,
 * each a title with its sum, joined by a thin thread. Each step folds;
 * « À venir » lists the charges, each ticked to be settled ahead or not
 * (this month's are, so one transfer covers the month). Once they paid,
 * « Déjà viré ? » marks the ticked charges paid ahead.
 */
export function RefundPage({
  recap,
  name,
  month,
  ticks,
  nothing,
  canAdvance,
  onToggle,
  onAdvance,
  children,
}: {
  recap: TransferRecap
  name: string
  /** `YYYY-MM`: the current month, where the steps split. */
  month: string
  ticks: ReadonlySet<string>
  /** Nothing open and nothing to come. */
  nothing: boolean
  /** They sent money that can pay the ticked charges. */
  canAdvance: boolean
  onToggle: (key: string) => void
  onAdvance: () => void
  /** Under the thread: the picture to share. */
  children?: ReactNode
}) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (key: string) => {
    haptic.key()
    setOpened((before) => {
      const next = new Set(before)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }
  if (nothing)
    return (
      <PanelPage title="Le remboursement">
        <Hint>{`Rien à régler avec ${name}.`}</Hint>
      </PanelPage>
    )
  const parts = refundParts(recap)
  const groups = groupsOf(recap, name)
  const steps: StepProps[] = []
  if (recap.before.length > 0)
    steps.push({
      id: 'before',
      title: beforeTitle(recap.from ?? `${month}-01`),
      icon: History,
      cents: parts.before,
      children: recap.before.map((line) => (
        <Line key={line.key} line={line} cents={line.sign * line.cents} />
      )),
    })
  if (groups.length > 0)
    steps.push({
      id: 'month',
      title: `En ${monthWord(month)}`,
      icon: CalendarDays,
      cents: parts.month,
      children: groups.map((group) => (
        <View key={group.key} accessibilityLabel={group.title}>
          <GroupTitle>{group.title}</GroupTitle>
          {group.lines.map((line) => (
            <Line key={line.key} line={line} cents={group.sign * line.cents} />
          ))}
        </View>
      )),
    })
  if (recap.coming.length > 0)
    steps.push({
      id: 'coming',
      title: parts.dueOn ? `Le ${shortDay(parts.dueOn)}` : 'À venir',
      icon: Clock,
      ahead: true,
      cents: recap.tickedCents,
      children: recap.coming.map((line) => (
        <ComingLine
          key={line.key}
          line={line}
          on={ticks.has(line.key)}
          onToggle={() => {
            haptic.choice()
            onToggle(line.key)
          }}
        />
      )),
    })
  return (
    <PanelPage title="Le remboursement">
      <Card style={{ paddingTop: 12, paddingHorizontal: 14 }}>
        {steps.map((step, index) => (
          <Step
            key={step.id}
            {...step}
            last={index === steps.length - 1}
            open={opened.has(step.id)}
            onToggle={() => toggle(step.id)}
          />
        ))}
      </Card>
      {canAdvance && (
        <Button
          kind="quiet"
          icon={Landmark}
          label="Déjà viré ?"
          onPress={() => {
            haptic.open()
            onAdvance()
          }}
        />
      )}
      {children}
    </PanelPage>
  )
}

interface StepProps {
  id: string
  title: string
  icon: LucideIcon
  /** Still to come: paler. */
  ahead?: boolean
  cents: number
  children: ReactNode
}

/**
 * A step of the thread: a tinted tile with its icon (blue when the step
 * is owed to the owner, grey when he owes it), a thin thread down to the
 * next one; the title and the sum as a pill on one line, the chevron at
 * the end, the lines once opened.
 */
function Step({
  title,
  icon: Icon,
  ahead = false,
  cents,
  last,
  open,
  onToggle,
  children,
}: StepProps & { last: boolean; open: boolean; onToggle: () => void }) {
  const theme = useTheme()
  const tone = cents < 0 ? theme.muted : theme.primary
  const fill = pale(tone, theme.card, theme)
  const Fold = open ? ChevronUp : ChevronDown
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 38, alignItems: 'center' }}>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: ahead ? 0.7 : 1,
            backgroundColor: fill,
          }}
        >
          <Icon size={19} color={tone} strokeWidth={2.4} />
        </View>
        {!last && (
          <View
            style={{
              flex: 1,
              width: 2,
              minHeight: 10,
              marginVertical: 6,
              borderRadius: 1,
              backgroundColor: theme.track,
            }}
          />
        )}
      </View>
      <View style={{ flex: 1, paddingBottom: 14 }}>
        <Press
          sink={0.98}
          accessibilityLabel={`${title}, ${signedCents(cents)}`}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          style={{
            minHeight: 44,
            gap: 8,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <T size={18} weight={600} numberOfLines={1} style={{ flex: 1 }}>
            {title}
          </T>
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 3,
              borderRadius: 99,
              backgroundColor: fill,
            }}
          >
            <T
              size={15.5}
              weight={600}
              tabular
              color={tone}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {signedCents(cents)}
            </T>
          </View>
          <Fold size={18} color={theme.muted} />
        </Press>
        {open && children}
      </View>
    </View>
  )
}

function GroupTitle({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T
      size={14.5}
      weight={600}
      color={theme.muted}
      accessibilityRole="header"
      style={{ paddingTop: 8 }}
    >
      {children}
    </T>
  )
}

function Line({ line, cents }: { line: RecapLine; cents: number }) {
  return (
    <View
      accessible
      style={{
        minHeight: 50,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <LineBody line={line} cents={cents} />
    </View>
  )
}

function ComingLine({
  line,
  on,
  onToggle,
}: {
  line: RecapLine
  on: boolean
  onToggle: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${line.name}, ${shortDay(line.date)}, ${signedCents(line.cents)}`}
      onPress={onToggle}
      style={{
        minHeight: 50,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on ? theme.primary : theme.track,
        }}
      >
        {on && <Check size={15} color={theme.onPrimary} strokeWidth={3} />}
      </View>
      <LineBody line={line} cents={line.cents} dim={!on} />
    </Press>
  )
}

function LineBody({
  line,
  cents,
  dim = false,
}: {
  line: RecapLine
  cents: number
  dim?: boolean
}) {
  const theme = useTheme()
  return (
    <>
      <Disc
        size={30}
        icon={categoryIcon(line.icon)}
        color={line.color}
        style={{ opacity: dim ? 0.45 : 1 }}
      />
      <View style={{ flex: 1, opacity: dim ? 0.45 : 1 }}>
        <T size={17} numberOfLines={1}>
          {line.name}
        </T>
        <T size={14.5} color={theme.muted} numberOfLines={1}>
          {shortDay(line.date)}
        </T>
      </View>
      <T
        size={17}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        color={dim ? theme.muted : theme.foreground}
        style={dim ? { textDecorationLine: 'line-through' } : undefined}
      >
        {signedCents(cents)}
      </T>
    </>
  )
}
