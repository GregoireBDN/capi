import { cascadeOf } from '@capi/shared/payslip-cascade'
import { Injectable } from '@nestjs/common'
import { monthOf, monthsBetween } from '#/common/calendar'
import { PayslipsService } from '#/payslips'
import type { AssistantChartDto } from '../dto/reply.dto'
import type { Measure } from '../reading/measure'
import {
  type Answers,
  type Asked,
  capital,
  linkTo,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { countWords } from './number-words'
import { dayWords, monthWords, ofWords, periodWords } from './period-words'

type Payslip = Awaited<ReturnType<PayslipsService['get']>>

/** A figure of a payslip, as « Salaire » shows it. */
interface Figure {
  readonly of: (payslip: Payslip) => number
  readonly says: string
}

const NET: Figure = { of: ({ netPaidCents }) => netPaidCents, says: 'net' }
const FIGURES: Partial<Record<Measure, Figure>> = {
  gross: { of: ({ grossCents }) => grossCents, says: 'brut' },
  taxable: {
    of: ({ netTaxableCents }) => netTaxableCents,
    says: 'net imposable',
  },
  tax: { of: ({ incomeTaxCents }) => incomeTaxCents, says: 'd’impôt retenu' },
  contributions: {
    of: (payslip) => cascadeOf(payslip).contributions,
    says: 'de cotisations',
  },
}

/** What to ask of a payslip next, besides what was just told. */
const NEXT: readonly (readonly [Measure | null, string])[] = [
  ['gross', 'Et le brut ?'],
  ['tax', 'Et l’impôt ?'],
  ['taxable', 'Et le net imposable ?'],
]

const sum = (payslips: readonly Payslip[], { of }: Figure) =>
  payslips.reduce((total, one) => total + of(one), 0)

/** The payslips kept (#1713): their own figures, never the bank's. */
@Injectable()
export class PayslipsAnswers {
  constructor(private readonly payslips: PayslipsService) {}

  readonly answers: Answers = { payslips: (asked) => this.asked(asked) }

  private async asked(asked: Asked): Promise<Reply> {
    const { period, measure } = asked.details
    const { years, payslips: latest } = await this.payslips.year()
    if (latest.length === 0)
      return reply('text', 'Pas encore de fiche de paie.', {
        link: linkTo('/salary'),
      })
    if (measure === 'count' && !period) {
      const all = await Promise.all(
        years.map((year) => this.payslips.year(year)),
      )
      return counted(
        all.reduce((sum, { payslips }) => sum + payslips.length, 0),
        asked,
      )
    }
    const figure = (measure && FIGURES[measure]) ?? NET
    if (!period) return one(asked, latest[0], figure)
    const [from, to] = [monthOf(period.from), monthOf(period.to)]
    const lists = await Promise.all(
      years
        .filter((year) => `${year}` >= from.slice(0, 4))
        .filter((year) => `${year}` <= to.slice(0, 4))
        .map((year) => this.payslips.year(year)),
    )
    const found = lists
      .flatMap(({ payslips }) => payslips)
      .filter(({ payMonth }) => payMonth >= from && payMonth <= to)
    if (found.length === 0)
      return reply(
        'text',
        `Pas de fiche de paie ${periodWords(period, asked.today)}.`,
        {
          link: linkTo('/salary', from === to ? from : null),
        },
      )
    if (measure === 'count') return counted(found.length, asked)
    return found.length === 1
      ? one(asked, found[0], figure)
      : several(asked, found, figure)
  }
}

const counted = (count: number, { details, today }: Asked): Reply =>
  reply('figure', 'Fiches de paie', {
    thing: { kind: 'page', id: '/salary' },
    words: countWords(count, 'fiche'),
    caption: details.period ? periodWords(details.period, today) : 'en tout',
    link: linkTo('/salary'),
  })

const percent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
})

/** « Mon taux d’imposition »: the one printed, else what was withheld. */
const rateOf = (payslip: Payslip): string =>
  cascadeOf(payslip).taxRate ??
  percent.format(
    payslip.netTaxableCents > 0
      ? payslip.incomeTaxCents / payslip.netTaxableCents
      : 0,
  )

function one(
  { details, today }: Asked,
  payslip: Payslip,
  figure: Figure,
): Reply {
  const { id, payMonth, paidOn } = payslip
  const rate = details.measure === 'share'
  const paid = figure === NET ? `, versé le ${dayWords(paidOn, today)}` : ''
  return reply(
    'figure',
    `Fiche de paie ${ofWords(monthWords(payMonth, today))}`,
    {
      thing: { kind: 'payslip', id },
      amountCents: rate ? null : figure.of(payslip),
      words: rate ? rateOf(payslip) : null,
      caption: rate ? 'du net imposable, en impôt' : `${figure.says}${paid}`,
      link: linkTo('/salary', payMonth),
      followUps: NEXT.filter(([measure]) => measure !== details.measure).map(
        ([, question]) => question,
      ),
    },
  )
}

function several(
  { details: { period }, drawn, today }: Asked,
  payslips: readonly Payslip[],
  figure: Figure,
): Reply {
  const chart = drawn ? chartOf(payslips, figure) : null
  const [{ payMonth }] = payslips
  const year = payMonth.slice(0, 4)
  return reply('figure', 'Fiches de paie', {
    thing: { kind: 'page', id: '/salary' },
    amountCents: sum(payslips, figure),
    caption: `${figure.says} ${periodWords(period!, today)}, ${countWords(payslips.length, 'fiche')}`,
    chart,
    rows: chart
      ? []
      : payslips.slice(0, ROWS_SHOWN).map((payslip) => ({
          kind: 'payslip',
          id: payslip.id,
          name: capital(monthWords(payslip.payMonth, today)),
          amountCents: figure.of(payslip),
          date: null,
        })),
    link: linkTo('/salary', year),
  })
}

/** From the first payslip to the last: a job begun in May has no April. */
function chartOf(
  payslips: readonly Payslip[],
  figure: Figure,
): AssistantChartDto {
  const months = payslips.map(({ payMonth }) => payMonth).sort()
  return {
    shape: 'bars',
    months: monthsBetween(months[0], months.at(-1)!).map((month) => {
      const paid = payslips.filter(({ payMonth }) => payMonth === month)
      return {
        month,
        amountCents: paid.length > 0 ? sum(paid, figure) : null,
        partial: false,
      }
    }),
  }
}
