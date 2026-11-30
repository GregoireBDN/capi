import { z } from 'zod'
import type { YearCategoryDto, YearReviewDto } from '../api/types.js'
import {
  euros,
  eurosOrUnknown,
  frenchDate,
  frenchMonth,
  signedEuros,
} from '../format.js'
import { defineTool } from './tool.js'

function categoryLine(c: YearCategoryDto): string {
  return `- ${c.name ?? 'Sans catégorie'} : ${euros(c.spentCents)}`
}

const percent = (rate: number | null) =>
  rate === null ? '—' : `${Math.round(rate * 100)} %`

export const yearReviewTool = defineTool({
  name: 'year_review',
  title: 'Bilan de l’année',
  description:
    'A calendar year at a glance: income, expenses, kept, month by month, top categories, net worth, compared like for like with last year.',
  inputSchema: {
    year: z
      .number()
      .int()
      .min(2000)
      .max(2099)
      .optional()
      .describe('Default: the current year.'),
  },
  async run({ api }, args) {
    const data = await api.get<YearReviewDto>('/api/year-review', {
      year: args.year,
    })
    const { period, totals, previous } = data
    if (period.status === 'empty' || period.until === null) {
      return `Aucune opération en ${period.year}.`
    }
    const lines = [
      `Bilan de ${period.year} : ${
        period.status === 'partial'
          ? `année partielle, données jusqu'au ${frenchDate(period.until)}`
          : 'année complète'
      }.`,
      `Revenus ${euros(totals.incomeCents)}, dépenses ${euros(-totals.expenseCents)}, gardé ${signedEuros(totals.savedCents)} (taux d'épargne ${percent(totals.savingsRate)}). Virements entre comptes exclus.`,
    ]
    if (previous) {
      lines.push(
        `${period.previousYear}${period.status === 'partial' ? ` jusqu'au ${frenchDate(period.previousUntil)}` : ''} : revenus ${euros(previous.incomeCents)}, dépenses ${euros(-previous.expenseCents)}, gardé ${signedEuros(previous.savedCents)}.`,
      )
    } else {
      lines.push(
        `Pas de comparaison avec ${period.previousYear} : ses données ne commencent pas en janvier.`,
      )
    }
    lines.push(
      '',
      'Mois par mois (revenus · dépenses · gardé) :',
      ...data.months
        .filter((m) => m.status !== 'empty')
        .map(
          (m) =>
            `- ${frenchMonth(m.month)}${m.status === 'partial' ? ` (jusqu'au ${m.throughDay})` : ''} : ${euros(m.incomeCents)} · ${euros(-m.expenseCents)} · ${signedEuros(m.savedCents)}`,
        ),
    )
    if (data.categories.length > 0) {
      lines.push(
        '',
        'Ce qui a coûté le plus :',
        ...data.categories.map(categoryLine),
      )
      if (data.otherCents > 0)
        lines.push(`- Autres : ${euros(data.otherCents)}`)
    }
    const up = data.biggestIncrease
    if (up) {
      lines.push(
        `Plus forte hausse : ${up.name ?? 'Sans catégorie'}, ${euros(up.spentCents)} contre ${euros(up.previousSpentCents)} en ${period.previousYear} (${signedEuros(up.deltaCents)}).`,
      )
    }
    const { netWorth } = data
    lines.push(
      '',
      `Patrimoine au ${frenchDate(netWorth.startDate)} : ${eurosOrUnknown(netWorth.startCents)} ; au ${frenchDate(netWorth.endDate)} : ${eurosOrUnknown(netWorth.endCents)}.`,
    )
    if (data.recurring) {
      lines.push(
        `Débits récurrents confirmés : ${euros(data.recurring.yearlyCents)} par an (${data.recurring.count}).`,
      )
    }
    if (data.envelopes && data.envelopes.withTargetCount > 0) {
      lines.push(
        `Enveloppes avec objectif atteintes : ${data.envelopes.reachedCount} sur ${data.envelopes.withTargetCount}.`,
      )
    }
    return lines.join('\n')
  },
})
