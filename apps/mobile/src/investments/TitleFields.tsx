import { typedQuantity } from '@capi/shared/holding'
import { formatCents } from '@capi/shared/money'
import { tickerOf } from '@capi/shared/positions'
import { titleFigures } from '@capi/shared/titles'
import type { HandTitleErrors, TitleDraft } from '@capi/shared/titles'
import { ScanBarcode, Type } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { pale, useTheme } from '#/lib/theme'
import { HOLDING_BADGE, HoldingRow } from '#/steps/HoldingAmount'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

const NAME_MAX = 200
const ISIN_MAX = 16

/**
 * A share's or a fund's ticker in a round badge (#1955): pale in a list,
 * filled at the head of what is asked about it.
 */
export function TitleBadge({
  title,
  big = false,
}: {
  title: { name: string; ticker: string | null }
  big?: boolean
}) {
  const theme = useTheme()
  const size = big ? HOLDING_BADGE : 40
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: big
          ? theme.primary
          : pale(theme.primary, theme.card, theme),
      }}
    >
      <T
        size={big ? 19 : 11}
        weight={700}
        color={big ? theme.onPrimary : theme.primary}
        allowFontScaling={false}
      >
        {tickerOf(title)}
      </T>
    </View>
  )
}

/**
 * Under how many of a title there are (#1955): the price of one, filled in
 * when Capi knows it, what was paid for one where it is asked, and all of
 * them together.
 */
export function TitleRows({
  draft,
  onChange,
  withPaid = false,
}: {
  draft: TitleDraft
  onChange: (draft: TitleDraft) => void
  /** Asks what one was paid too, which gives the result. */
  withPaid?: boolean
}) {
  const { totalCents } = titleFigures(draft)
  return (
    <>
      <PriceRow
        label="Prix d’un titre"
        value={draft.price}
        onChange={(price) => onChange({ ...draft, price })}
      />
      {withPaid && (
        <PriceRow
          label="Payé par titre"
          value={draft.paid}
          onChange={(paid) => onChange({ ...draft, paid })}
        />
      )}
      <HoldingRow label="En tout">
        {totalCents === null ? '—' : formatCents(totalCents)}
      </HoldingRow>
    </>
  )
}

function PriceRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <HoldingRow label={label}>
      <View
        style={{
          height: 44,
          flexShrink: 1,
          borderRadius: 14,
          paddingHorizontal: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          backgroundColor: theme.control,
        }}
      >
        <AmountField
          label={label}
          value={value}
          onChange={onChange}
          // Exact decimal text, as many decimals as the price has.
          read={typedQuantity}
          size={18}
          color={value ? theme.foreground : theme.muted}
        />
        <T size={18} weight={600}>
          €
        </T>
      </View>
    </HoldingRow>
  )
}

/**
 * A share or a fund no list knows, typed by hand: its name and the code its
 * bank or broker shows beside it.
 */
export function HandTitleFields({
  typed,
  onChange,
  errors,
}: {
  typed: { name: string; isin: string }
  onChange: (typed: { name: string; isin: string }) => void
  /** What is missing, once « Continuer » was touched. */
  errors: HandTitleErrors
}) {
  return (
    <Card style={{ padding: 16, gap: 16 }}>
      <Labelled label="Son nom">
        <TextField
          icon={Type}
          label="ex. Amundi PEA Monde"
          accessibilityLabel="Son nom"
          value={typed.name}
          onChange={(name) => onChange({ ...typed, name })}
          maxLength={NAME_MAX}
          autoFocus
          error={errors.name}
        />
      </Labelled>
      <Labelled label="Son code (ISIN)">
        <TextField
          icon={ScanBarcode}
          label="FR0000000000"
          accessibilityLabel="Son code (ISIN)"
          value={typed.isin}
          onChange={(isin) => onChange({ ...typed, isin })}
          maxLength={ISIN_MAX}
          autoCapitalize="characters"
          error={errors.isin}
          hint="12 caractères, à côté du nom chez ton courtier"
        />
      </Labelled>
    </Card>
  )
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <T weight={600}>{label}</T>
      {children}
    </View>
  )
}
