import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AwayPage, ExtraTripPage, OtherCarPage } from '#/cars/MonthForms'
import { MonthPage } from '#/cars/MonthPage'
import type { MonthForm } from '#/cars/MonthPage'
import { useContactFuel } from '#/cars/queries'
import { EmptyState } from '#/ui/EmptyState'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

const FORMS = { trip: OtherCarPage, extra: ExtraTripPage, away: AwayPage }

/**
 * A fuel month of a person's page (#963), a half panel: `contactId` and
 * `month`. What is noted on it is a page of the same panel; the month reads
 * again under it and stays open.
 */
export default function FuelMonth() {
  const params = useLocalSearchParams<{ contactId: string; month: string }>()
  const { share, months, loading } = useContactFuel(params.contactId)
  const month = months.find((row) => row.month === params.month)
  const [form, setForm] = useState<MonthForm>('trip')
  const [step, setStep] = useState(0)
  if (!share || !month)
    return (
      <Sheet>
        {!loading && (
          <View style={{ padding: 18, paddingTop: 40 }}>
            <EmptyState icon={SearchX} title="Mois introuvable" />
          </View>
        )}
      </Sheet>
    )
  const Form = FORMS[form]
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <MonthPage
          share={share}
          month={month}
          onOpen={(next) => {
            setForm(next)
            setStep(1)
          }}
        />
        <Form
          key={form}
          share={share}
          month={month.month}
          onBack={() => setStep(0)}
        />
      </PanelPages>
    </Sheet>
  )
}
