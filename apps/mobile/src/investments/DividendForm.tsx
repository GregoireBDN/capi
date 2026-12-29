import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { dividendFacts } from '@capi/shared/panel-facts'
import { dividendErrors, shortName, tickerOf } from '@capi/shared/positions'
import { Building2 } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { accountBadge } from '#/amount/account-badge'
import { MoneyForm } from '#/amount/MoneyForm'
import type { AccountDto, DividendDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { lineColor } from './Lines'
import { removeDividend, saveDividend } from './queries'
import { useSave } from './use-save'

/** A line a dividend can be paid by. */
export interface DividendLine {
  isin: string
  name: string
  ticker: string | null
}

/** No line named: the broker's notice does not always say. */
const NO_LINE = 'none'

/**
 * The account's lines, each in its colour, and the dividend's own security,
 * still offered once it was sold.
 */
function linesOffered(
  lines: readonly DividendLine[],
  dividend: DividendDto | undefined,
  theme: Theme,
) {
  const sold =
    dividend?.isin &&
    dividend.securityName &&
    !lines.some((line) => line.isin === dividend.isin)
      ? [{ isin: dividend.isin, name: dividend.securityName, ticker: null }]
      : []
  return [...lines, ...sold].map((line, index) => ({
    value: line.isin,
    label: shortName(line.name),
    letters: tickerOf(line),
    color: lineColor(index, theme),
  }))
}

/**
 * A dividend typed from the broker's notice (#414, #1279): the net amount
 * first, its day, then the line that paid it among the account's. Its card
 * shows that line once it is chosen, the account until then (#1631). Added,
 * corrected or deleted after a question.
 */
export function DividendForm({
  account,
  dividend,
  dividends,
  lines,
  today,
  onDone,
  onBack,
  children,
}: {
  account: AccountDto
  /** The dividend to correct; a new one without it. */
  dividend?: DividendDto
  /** All of them: the year's total is said on the card. */
  dividends: readonly DividendDto[]
  lines: readonly DividendLine[]
  today: string
  /** Saved or deleted: the panel closes, or turns back to its list. */
  onDone: () => void
  /** Opened from the list: ‹ turns back to it. */
  onBack?: () => void
  /** Where the panel puts the form's page, and its keys at the foot. */
  children?: (page: ReactNode, dock: ReactNode) => ReactNode
}) {
  const theme = useTheme()
  const [amount, setAmount] = useState(() =>
    dividend ? centsToInput(dividend.amountCents) : '',
  )
  const [paidOn, setPaidOn] = useState(dividend?.paidOn ?? today)
  const [isin, setIsin] = useState(dividend?.isin ?? NO_LINE)
  const { busy, refusal, run } = useSave(onDone)
  const errors = dividendErrors({ paidOn, amount }, today)
  const cents = parseAmountToCents(amount)
  const offered = linesOffered(lines, dividend, theme)
  const line = offered.find(({ value }) => value === isin)
  const save = () => {
    if (cents === null) return
    void run(
      () =>
        saveDividend(account.id, dividend?.id, {
          paidOn,
          amountCents: cents,
          isin: line ? isin : null,
        }),
      dividend ? 'Dividende modifié' : 'Dividende ajouté',
    )
  }
  const askRemoval = (removed: DividendDto) =>
    ask({
      title: 'Supprimer ce dividende ?',
      about: `Le dividende du ${formatCalendarDate(removed.paidOn)} (${formatCents(removed.amountCents)}) ne sera plus compté.`,
      action: 'Supprimer',
      run: () =>
        void run(
          () => removeDividend(account.id, removed.id),
          'Dividende supprimé',
        ),
    })
  return (
    <MoneyForm
      badge={line ?? accountBadge(account.type, theme)}
      name={line?.label ?? account.name}
      gesture="Dividende reçu"
      facts={dividendFacts(
        dividends,
        { id: dividend?.id, paidOn, cents },
        today,
      )}
      amount={{
        label: 'Montant net',
        value: amount,
        onChange: setAmount,
        autoFocus: !dividend,
        // An empty new form isn't wrong.
        error: amount.trim() === '' ? undefined : errors.amount,
      }}
      day={{ label: 'Reçu le', value: paidOn, onChange: setPaidOn, today }}
      lists={
        offered.length > 0
          ? [
              {
                label: 'Versé par',
                value: isin,
                none: { value: NO_LINE, hint: 'Action ou fonds' },
                onChange: setIsin,
                choices: [
                  {
                    value: NO_LINE,
                    label: 'Sans préciser',
                    icon: Building2,
                    color: theme.muted,
                  },
                  ...offered,
                ],
              },
            ]
          : []
      }
      onBack={onBack}
      refusal={refusal}
      save={{
        busy,
        disabled: Object.keys(errors).length > 0,
        onSave: save,
        onDelete: dividend ? () => askRemoval(dividend) : undefined,
      }}
    >
      {children}
    </MoneyForm>
  )
}
