import { currentMonth } from '@capi/shared/calendar'
import { payslipMonths } from '@capi/shared/month-picker'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Banknote, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PayslipYearDto } from '#/api/types.gen'
import { Loading } from '#/home/Quiet'
import { yearOf } from '#/lib/months'
import { Gated } from '#/nav/Gated'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Hero } from '#/salary/Hero'
import { Incomes } from '#/salary/Incomes'
import { openNewPayslip, openPayslip, openSalary } from '#/salary/open'
import { payslipsQuery } from '#/salary/queries'
import { SalaryCalendar } from '#/salary/SalaryCalendar'
import { YearTotals } from '#/salary/YearTotals'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { MonthKey } from '#/ui/MonthKey'
import { PillChoice } from '#/ui/PillChoice'
import { Pinned } from '#/nav/head-slot'

/** The years offered as pills; the others are in the month's picker. */
const YEARS_SHOWN = 4

/**
 * « Salaire » (#791; « Les mois », #2007): the chosen month's net paid in
 * large, the years as pills, the year's twelve months in one white card,
 * then its gross and net taxable. A month opens on its payslip from the
 * gross down to the net. Information only: income is the bank rows.
 * `?year=` and `?month=` are the web's own.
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
        main={{
          label: 'Ajouter une fiche de paie',
          onPress: () => openNewPayslip(),
        }}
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
 * The chosen month, under the title like Bilan: the latest payslip's
 * until a key or the picker moves it; a month of another year loads that
 * year.
 */
function useChosenMonth(data: PayslipYearDto, asked?: string) {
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
  const { month, pick } = useChosenMonth(data, asked)
  const { categoryId } = data.salary
  return (
    <>
      {month && (
        <Pinned>
          <MonthKey
            month={month}
            current={today}
            max={today}
            firstYear={Math.min(yearOf(today), ...data.years)}
            {...payslipMonths(data)}
            onPick={pick}
          />
        </Pinned>
      )}
      <Hero data={data} month={month} />
      {data.years.length > 1 && (
        <PillChoice
          label="Année"
          value={data.year ?? data.years[0]}
          options={data.years
            .slice(0, YEARS_SHOWN)
            .map((one) => ({ value: one, label: String(one) }))}
          onChange={showYear}
        />
      )}
      <SalaryCalendar
        data={data}
        onOpen={(payslip) => openPayslip(payslip.id)}
        onAdd={openNewPayslip}
      />
      <YearTotals data={data} />
      <Incomes />
      {categoryId && month && (
        <PageEnd>
          <Button
            kind="card"
            icon={Pencil}
            label="Salaire prévu"
            onPress={() => openSalary(categoryId)}
          />
        </PageEnd>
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
