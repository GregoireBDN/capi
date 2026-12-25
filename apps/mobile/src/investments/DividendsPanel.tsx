import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { dividendErrors, shortName } from '@capi/shared/positions'
import { Coins, Plus } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { WeekCard } from '#/add/WeekCard'
import type { DividendDto, DividendsDto } from '#/api/types.gen'
import { Fact } from '#/crypto/AssetCard'
import { Named, PanelPage, Refused } from '#/crypto/PanelParts'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { Row } from '#/ui/Row'
import { BigAmount, useSave } from './Forms'
import { removeDividend, saveDividend } from './queries'

/** A line a dividend can be paid by. */
export interface DividendLine {
  isin: string
  name: string
}

/** No line named: the broker's notice does not always say. */
const NO_LINE = 'none'

/**
 * A compte-titres' dividends (#414), newest first, with their totals: a
 * tap opens one to correct or delete, « Ajouter » a new one. Information
 * only: they change neither the value nor the invested amount. An archived
 * account's only show.
 */
export function DividendList({
  data,
  onEdit,
}: {
  data: DividendsDto
  /** Absent when the account can't be changed (archived). */
  onEdit?: (dividend?: DividendDto) => void
}) {
  const open = (dividend?: DividendDto) =>
    onEdit &&
    (() => {
      haptic.open()
      onEdit(dividend)
    })
  return (
    <PanelPage
      title="Dividendes"
      about="D’après les avis de votre courtier. Ils ne changent ni la valeur ni le montant investi."
    >
      {onEdit && <Button icon={Plus} label="Ajouter" onPress={open()!} />}
      {data.dividends.length === 0 ? (
        <EmptyState inline icon={Coins} title="Aucun dividende" />
      ) : (
        <>
          <Fact
            label="Sur 12 mois"
            value={formatCents(data.last12MonthsCents)}
          />
          <Fact label="Au total" value={formatCents(data.totalCents)} />
          <Card style={{ paddingVertical: 4 }}>
            {data.dividends.map((dividend) => (
              <Row
                key={dividend.id}
                title={formatCalendarDate(dividend.paidOn)}
                subtitle={
                  dividend.securityName
                    ? shortName(dividend.securityName)
                    : undefined
                }
                amount={formatCents(dividend.amountCents)}
                onPress={open(dividend)}
              />
            ))}
          </Card>
        </>
      )}
    </PanelPage>
  )
}

/**
 * A dividend typed from the broker's notice (#414, #1279): the net amount
 * first, its day, then the line that paid it among the account's. Added,
 * corrected or deleted after a question.
 */
export function DividendForm({
  accountId,
  dividend,
  lines,
  today,
  onDone,
  onBack,
  children,
}: {
  accountId: string
  /** The dividend to correct; a new one without it. */
  dividend?: DividendDto
  lines: readonly DividendLine[]
  today: string
  /** Saved or deleted: the panel closes, or turns back to its list. */
  onDone: () => void
  /** Opened from the list: ‹ turns back to it. */
  onBack?: () => void
  /** Where the panel puts the form's page, and its keys at the foot. */
  children: (page: ReactNode, dock: ReactNode) => ReactNode
}) {
  const [amount, setAmount] = useState(() =>
    dividend ? centsToInput(dividend.amountCents) : '',
  )
  const [paidOn, setPaidOn] = useState(dividend?.paidOn ?? today)
  const [isin, setIsin] = useState(dividend?.isin ?? NO_LINE)
  const { busy, refusal, run } = useSave(onDone)
  const errors = dividendErrors({ paidOn, amount }, today)
  // The dividend's own security stays offered once it was sold.
  const offered =
    dividend?.isin &&
    dividend.securityName &&
    !lines.some((line) => line.isin === dividend.isin)
      ? [...lines, { isin: dividend.isin, name: dividend.securityName }]
      : lines
  const page = (
    <PanelPage
      title={dividend ? 'Modifier le dividende' : 'Ajouter un dividende'}
      onBack={onBack}
      foot={dividend ? 250 : 190}
    >
      <BigAmount
        label="Montant net"
        value={amount}
        onChange={setAmount}
        autoFocus={!dividend}
      />
      <Named name="Reçu le">
        <WeekCard value={paidOn} today={today} onChange={setPaidOn} />
      </Named>
      {offered.length > 0 && (
        <Named name="Ligne">
          <Card style={{ padding: 6 }}>
            <ChoiceRows
              options={[
                { value: NO_LINE, label: 'Non précisée' },
                ...offered.map((line) => ({
                  value: line.isin,
                  label: shortName(line.name),
                })),
              ]}
              value={isin}
              onChange={setIsin}
            />
          </Card>
        </Named>
      )}
    </PanelPage>
  )
  const dock = (
    <SaveDock
      onSave={() => {
        const cents = parseAmountToCents(amount)
        if (cents === null) return
        void run(
          () =>
            saveDividend(accountId, dividend?.id, {
              paidOn,
              amountCents: cents,
              isin: isin === NO_LINE ? null : isin,
            }),
          dividend ? 'Dividende modifié' : 'Dividende ajouté',
        )
      }}
      busy={busy}
      disabled={Object.keys(errors).length > 0}
      above={<Refused text={refusal} />}
      onDelete={
        dividend
          ? () =>
              ask({
                title: 'Supprimer ce dividende ?',
                about: `Le dividende du ${formatCalendarDate(dividend.paidOn)} (${formatCents(dividend.amountCents)}) ne sera plus compté.`,
                action: 'Supprimer',
                run: () =>
                  void run(
                    () => removeDividend(accountId, dividend.id),
                    'Dividende supprimé',
                  ),
              })
          : undefined
      }
    />
  )
  return children(page, dock)
}
