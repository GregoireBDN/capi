import { formatWholeEuros } from '@capi/shared/money'
import { payMonthName } from '@capi/shared/payslip-form'
import { Pencil, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import type { PayslipYearDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openNewPayslip, openPayslip, openSalary } from './open'
import { PayCheque } from './PayCheque'

/**
 * The chosen month's payslip as a cheque with its « Voir la fiche »; a
 * month without one, a key to add it; before any payslip, the salary set
 * by hand (« Salaire prévu »).
 */
export function Hero({
  data,
  month,
}: {
  data: PayslipYearDto
  /** None before the first payslip. */
  month: string | null
}) {
  const theme = useTheme()
  if (!month) {
    const { currentCents, categoryId } = data.salary
    return (
      <Card style={{ padding: 18, gap: 14 }}>
        <View accessible>
          <T size={17} color={theme.muted}>
            Salaire prévu
          </T>
          <T
            size={44}
            weight="figure"
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
            color={currentCents > 0 ? theme.good : undefined}
          >
            {formatWholeEuros(currentCents)}
          </T>
        </View>
        {categoryId && (
          <Button
            kind="quiet"
            icon={Pencil}
            label="Modifier"
            onPress={() => openSalary(categoryId)}
          />
        )}
      </Card>
    )
  }
  const payslip = data.payslips.find((one) => one.payMonth === month)
  if (payslip)
    return (
      <PayCheque payslip={payslip} onOpen={() => openPayslip(payslip.id)} />
    )
  return (
    <Card style={{ padding: 18, gap: 14 }}>
      <T size={18} color={theme.muted} style={{ textAlign: 'center' }}>
        Pas de fiche de paie en {payMonthName(month).toLowerCase()}.
      </T>
      <Button
        icon={Plus}
        label="Ajouter la fiche"
        onPress={() => openNewPayslip(month)}
      />
    </Card>
  )
}
