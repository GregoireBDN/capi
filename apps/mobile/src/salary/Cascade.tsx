import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { cascadeOf, formatRate } from '@capi/shared/payslip-cascade'
import type { CascadeGroup, PayslipLine } from '@capi/shared/payslip-cascade'
import {
  Building,
  Check,
  ChevronDown,
  HeartPulse,
  Landmark,
  Shield,
  SlidersHorizontal,
  Utensils,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { PayslipDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { payColours } from './colours'

const DISC = 40
type Side = 'employee' | 'employer'

/** A head that folds its lines out, or stays still without any. */
function Fold({
  label,
  open,
  onToggle,
  children,
}: {
  label: string
  /** Undefined: nothing to open. */
  open?: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const layout = {
    minHeight: 44,
    gap: 12,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  }
  if (open === undefined)
    return (
      <View accessible accessibilityLabel={label} style={layout}>
        {children}
      </View>
    )
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      onPress={() => {
        haptic.key()
        onToggle()
      }}
      style={layout}
    >
      {children}
    </Press>
  )
}

function Turn({ open, size = 20 }: { open: boolean; size?: number }) {
  const theme = useTheme()
  return (
    <ChevronDown
      size={size}
      color={theme.muted}
      style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
    />
  )
}

/** A step of the cascade: its disc, name, amount and share of the gross. */
function Step({
  icon,
  colour,
  name,
  cents,
  gross,
  takes = false,
  strong = false,
  groups = [],
}: {
  icon: LucideIcon
  colour: string
  name: string
  cents: number
  gross: number
  /** Taken from the pay: shown « − ». */
  takes?: boolean
  strong?: boolean
  /** What it opens on; nothing to open without any. */
  groups?: CascadeGroup[]
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const folds = groups.length > 0
  const amount = `${takes && cents > 0 ? '−' : ''}${formatWholeEuros(Math.abs(cents))}`
  return (
    <View style={{ gap: 4 }}>
      <Fold
        label={`${name}, ${amount}`}
        open={folds ? open : undefined}
        onToggle={() => setOpen(!open)}
      >
        <Disc icon={icon} color={colour} size={DISC} />
        <T size={18} weight={500} numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </T>
        <T
          size={18}
          weight={600}
          tabular
          color={strong ? theme.good : undefined}
        >
          {amount}
        </T>
        {folds && <Turn open={open} />}
      </Fold>
      <View style={{ marginLeft: DISC + 12 }}>
        <Meter
          value={Math.abs(cents)}
          max={Math.max(1, gross)}
          color={colour}
        />
      </View>
      {open && <Groups groups={groups} side="employee" />}
    </View>
  )
}

/** The families of a step, each opening on its printed lines. */
function Groups({ groups, side }: { groups: CascadeGroup[]; side: Side }) {
  const theme = useTheme()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <View
      style={{
        marginTop: 8,
        padding: 6,
        paddingHorizontal: 12,
        borderRadius: radii.control,
        backgroundColor: theme.fill,
      }}
    >
      {groups.map((group) => {
        const shown = open === group.group
        const cents = formatWholeEuros(group.cents)
        return (
          <View key={group.group}>
            <Fold
              label={`${group.name}, ${cents}`}
              open={shown}
              onToggle={() => setOpen(shown ? null : group.group)}
            >
              <T size={17} numberOfLines={1} style={{ flex: 1 }}>
                {group.name}
              </T>
              <T size={17} tabular>
                {cents}
              </T>
              <Turn open={shown} size={17} />
            </Fold>
            {shown && (
              <View style={{ gap: 8, paddingBottom: 10 }}>
                {group.lines.map((line, index) => (
                  <Printed key={index} line={line} side={side} />
                ))}
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}

/** A line as printed on the payslip, its rate after it. */
function Printed({ line, side }: { line: PayslipLine; side: Side }) {
  const theme = useTheme()
  const employee = side === 'employee'
  const cents = employee
    ? -(line.employeeCents ?? 0)
    : (line.employerCents ?? 0)
  const rate = employee ? line.employeeRate : line.employerRate
  const said =
    rate && line.group !== 'meal_vouchers'
      ? `${line.label} · ${formatRate(rate)}`
      : line.label
  return (
    <View accessible style={{ gap: 10, flexDirection: 'row' }}>
      <T size={15} color={theme.muted} style={{ flex: 1 }}>
        {said}
      </T>
      <T size={15} color={theme.muted} tabular>
        {formatCents(cents)}
      </T>
    </View>
  )
}

/** What the employer pays on top of the gross, by family. */
function Employer({
  cents,
  groups,
}: {
  cents: number
  groups: CascadeGroup[]
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const folds = groups.length > 0
  const amount = `+ ${formatWholeEuros(cents)}`
  return (
    <Card style={{ padding: 14 }}>
      <Fold
        label={`Employeur, ${amount}`}
        open={folds ? open : undefined}
        onToggle={() => setOpen(!open)}
      >
        <Disc icon={Building} color={theme.muted} size={DISC} />
        <T size={18} weight={500} numberOfLines={1} style={{ flex: 1 }}>
          Employeur
        </T>
        <T size={18} weight={600} tabular>
          {amount}
        </T>
        {folds && <Turn open={open} />}
      </Fold>
      {open && <Groups groups={groups} side="employer" />}
    </Card>
  )
}

/**
 * A payslip from the gross down to the net paid (#842, the owner's
 * « A · Cascade »): one step per thing taken, each with its share of the
 * gross; the contributions open on their families and each family on its
 * printed lines; what the employer pays on top below.
 */
export function Cascade({ payslip }: { payslip: PayslipDto }) {
  const colours = payColours(useTheme())
  const c = cascadeOf(payslip)
  const step = { gross: c.gross, takes: true }
  return (
    <>
      <Card
        accessibilityLabel="Du brut au net payé"
        style={{ padding: 14, gap: 14 }}
      >
        <Step
          icon={Wallet}
          colour={colours.gross}
          name="Brut"
          cents={c.gross}
          gross={c.gross}
        />
        <Step
          {...step}
          icon={Shield}
          colour={colours.contributions}
          name="Cotisations"
          cents={c.contributions}
          groups={c.groups}
        />
        {c.mutual !== 0 && (
          <Step
            {...step}
            icon={HeartPulse}
            colour={colours.mutual}
            name="Mutuelle"
            cents={c.mutual}
          />
        )}
        {c.mealVouchers !== 0 && (
          <Step
            {...step}
            icon={Utensils}
            colour={colours.resto}
            name="Titres-restaurant"
            cents={c.mealVouchers}
          />
        )}
        {c.adjustments !== 0 && (
          <Step
            {...step}
            icon={SlidersHorizontal}
            colour={colours.adjustments}
            name="Autres"
            cents={c.adjustments}
          />
        )}
        <Step
          {...step}
          icon={Landmark}
          colour={colours.tax}
          name={c.taxRate ? `Impôt · ${c.taxRate}` : 'Impôt'}
          cents={c.tax}
        />
        <Step
          icon={Check}
          colour={colours.paid}
          name="Net payé"
          cents={c.paid}
          gross={c.gross}
          strong
        />
      </Card>
      {c.employer !== null && (
        <Employer cents={c.employer} groups={c.employerGroups} />
      )}
    </>
  )
}
