import { currentMonth } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Banknote, Pencil, ReceiptText } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PayslipYearDto } from '#/api/types.gen'
import { Loading } from '#/home/Quiet'
import { yearOf } from '#/lib/months'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Hero } from '#/salary/Hero'
import { Incomes } from '#/salary/Incomes'
import { openNewPayslip, openPayslip, openSalary } from '#/salary/open'
import { payslipsQuery } from '#/salary/queries'
import { SalaryCalendar } from '#/salary/SalaryCalendar'
import { YearBar } from '#/salary/YearBar'
import { askMonth } from '#/ui/ask-month'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { MonthBar } from '#/ui/Months'
import { PillChoice } from '#/ui/PillChoice'
import { Pinned } from '#/nav/head-slot'

/** The years offered as pills; the others are a month away, by ‹ ›. */
const YEARS_SHOWN = 4

/**
 * « Salaire » (#791, « C · Calendrier », #1095): the chosen month's payslip
 * as a blue cheque, the year's net taxable over its gross in one bar, then
 * the year's twelve months, each its payslip's ring and whether the pay
 * reached the bank. A month opens on its payslip from the gross down to the
 * net. Information only: income is the bank rows. `?year=` and `?month=`
 * are the web's own.
 */
function Salary() {
  const params = useLocalSearchParams<{ year?: string; month?: string }>()
  const asked = Number(params.year ?? params.month?.slice(0, 4))
  const year = Number.isInteger(asked) && asked > 0 ? asked : undefined
  const read = useQuery(payslipsQuery(year))
  return (
    <Screen>
      <PageHeader
        title="Salaire"
        icon={Banknote}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {read.data ? (
        <Found data={read.data} asked={params.month} />
      ) : read.isError ? (
        <LoadError
          error={read.error}
          busy={read.isFetching}
          onRetry={() => void read.refetch()}
        />
      ) : (
        <View accessibilityLabel="Chargement" style={{ gap: 11 }}>
          <Loading />
          <Loading />
        </View>
      )}
    </Screen>
  )
}

const showYear = (year: number) =>
  router.setParams({ year: String(year), month: undefined })

/**
 * The cheque's month, under the title like Bilan: the latest payslip's
 * until a key or the picker moves it; a month of another year loads that
 * year.
 */
function useChequeMonth(data: PayslipYearDto, asked?: string) {
  const [chosen, setChosen] = useState<string | null>(null)
  const month = chosen ?? asked ?? data.payslips.at(0)?.payMonth ?? null
  const pick = (target: string) => {
    setChosen(target)
    if (data.year && yearOf(target) !== data.year) showYear(yearOf(target))
  }
  return { month, pick }
}

function Found({ data, asked }: { data: PayslipYearDto; asked?: string }) {
  const today = currentMonth()
  const { month, pick } = useChequeMonth(data, asked)
  const { categoryId } = data.salary
  return (
    <>
      {month && (
        <Pinned>
          <MonthBar
            month={month}
            max={today}
            onChange={pick}
            onOpen={() =>
              askMonth({
                month,
                current: today,
                max: today,
                firstYear: Math.min(yearOf(today), ...data.years),
                withData: new Set(data.payslips.map((one) => one.payMonth)),
                onPick: pick,
              })
            }
          />
        </Pinned>
      )}
      <Hero data={data} month={month} />
      {data.years.length > 1 && (
        <PillChoice
          label="Année"
          centred
          value={data.year ?? data.years[0]}
          options={data.years
            .slice(0, YEARS_SHOWN)
            .map((one) => ({ value: one, label: String(one) }))}
          onChange={showYear}
        />
      )}
      <YearBar data={data} />
      <SalaryCalendar
        data={data}
        onOpen={(payslip) => openPayslip(payslip.id)}
        onAdd={openNewPayslip}
      />
      <Incomes />
      {/* The app has no « ⋮ »: the page's two actions end it. */}
      <Button
        icon={ReceiptText}
        label="Ajouter une fiche de paie"
        onPress={() => openNewPayslip()}
      />
      {categoryId && month && (
        <Button
          kind="quiet"
          icon={Pencil}
          label="Salaire prévu"
          onPress={() => openSalary(categoryId)}
        />
      )}
    </>
  )
}

export default function SalaryRoute() {
  return (
    <Gated path="/salary">
      <Salary />
    </Gated>
  )
}
