import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { barOf } from '@capi/shared/payslip-cascade'
import type { PayslipLine } from '@capi/shared/payslip-cascade'
import { payslipNotices } from '@capi/shared/payslip-form'
import type { PayslipFields } from '@capi/shared/payslip-form'
import { formatShortDay } from '@capi/shared/period'
import { plural } from '@capi/shared/plural'
import { Check, Pencil, TriangleAlert, Wallet } from 'lucide-react-native'
import { View } from 'react-native'
import type { PayslipPreviewDto } from '#/api/types.gen'
import { TickTile } from '#/cars/TickTile'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Hint, Refusal } from '#/settle/Parts'
import { PanelPage } from '#/ui/PanelPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { SplitBar } from '#/ui/SplitBar'
import { T, TIGHT_TEXT } from '#/ui/T'
import { payColours } from './colours'

/** Something the check found: said, never blocking but a double. */
function Notice({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityRole="alert"
      style={{
        padding: 14,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: radii.control,
        backgroundColor: mix(theme.warning, theme.background, 0.18),
      }}
    >
      <TriangleAlert size={19} color={theme.foreground} />
      <T size={16} style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  )
}

/** The net paid over where the gross went. */
function Summary({
  fields,
  lines,
}: {
  fields: PayslipFields
  lines: PayslipLine[]
}) {
  const theme = useTheme()
  const colours = payColours(theme)
  const bar = barOf({
    ...fields,
    lines: [],
    incomeTaxRate: null,
    employerChargesCents: null,
  })
  return (
    <Card style={{ padding: 16, gap: 10 }}>
      <View
        accessible
        style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}
      >
        <T size={17} color={theme.muted} style={{ flex: 1 }}>
          Net payé
        </T>
        <T
          size={24}
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {formatCents(fields.netPaidCents)}
        </T>
      </View>
      <SplitBar
        total={fields.grossCents}
        label={`Brut ${formatCents(fields.grossCents)}`}
        parts={(['paid', 'contributions', 'resto', 'tax'] as const).map(
          (key) => ({ key, value: bar[key], color: colours[key] }),
        )}
      />
      {lines.length > 0 && (
        <T size={15} color={theme.muted}>
          {plural(lines.length, 'ligne lue', 'lignes lues')}
        </T>
      )}
    </Card>
  )
}

/**
 * The second step of a new payslip: what Capi checked and the bank row to
 * link. Nothing is linked without « Arrivé », and nothing is written before
 * « Ajouter ».
 */
export function CheckPage({
  fields,
  lines,
  preview,
  link,
  salary,
  busy,
  error,
  onLink,
  onSalary,
  onAdd,
  onBack,
}: {
  fields: PayslipFields
  /** The lines a PDF gave; none typed by hand. */
  lines: PayslipLine[]
  preview: PayslipPreviewDto
  link: boolean
  /** Whether « Salaire prévu » follows this net paid; null: not offered. */
  salary: { follow: boolean } | null
  busy: boolean
  error: string | null
  onLink: (link: boolean) => void
  onSalary: (follow: boolean) => void
  onAdd: () => void
  onBack: () => void
}) {
  const proposed = preview.proposedTransaction
  return (
    <PanelPage title={fields.employer}>
      <Summary fields={fields} lines={lines} />
      {payslipNotices(preview).map((text) => (
        <Notice key={text}>{text}</Notice>
      ))}
      {proposed ? (
        <TickTile
          icon={Check}
          label={`Arrivé le ${formatShortDay(proposed.bookingDate)} · ${formatCents(proposed.amountCents)}`}
          on={link}
          onChange={onLink}
        />
      ) : (
        <Hint>
          {`Aucun virement de ce montant autour du ${formatShortDay(fields.paidOn)}`}
        </Hint>
      )}
      {salary && (
        <TickTile
          icon={Wallet}
          label={`Salaire prévu : ${formatWholeEuros(fields.netPaidCents)}`}
          on={salary.follow}
          onChange={onSalary}
        />
      )}
      <Refusal error={error} />
      <Button
        icon={Check}
        label="Ajouter"
        busy={busy}
        disabled={preview.existingId !== null}
        onPress={onAdd}
      />
      <Button
        kind="quiet"
        icon={Pencil}
        label="Modifier"
        disabled={busy}
        onPress={onBack}
      />
    </PanelPage>
  )
}
