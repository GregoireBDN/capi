import {
  CalendarClock,
  Mail,
  ReceiptText,
  Trash2,
  Undo2,
  X,
} from 'lucide-react-native'
import { centsToInput } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import {
  DEFAULT_TERM,
  followLabel,
  PREPAID_TERMS,
  prepaidMonthlyCents,
} from '@capi/shared/subscription-follow'
import type { EditDraft } from '@capi/shared/transaction-draft'
import type { EnvelopeSummaryDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { AmountBox } from './AmountBox'
import { DetailPage } from './DetailPage'

export type More = 'prepaid' | 'envelope' | 'receipt'

const NONE = 'none'
const PREPAID = 'prepaid'

/** The term #439 suggests, while nothing is chosen. */
function followValue(item: TransactionDto, draft: EditDraft): string {
  const untouched =
    !draft.prepaidTermMonths && !draft.recurringCadence && !item.prepaidItemId
  return untouched && item.prepaidSuggestion
    ? `${item.prepaidSuggestion.termMonths} mois ?`
    : followLabel({
        cadence: draft.recurringCadence,
        termMonths: draft.prepaidTermMonths,
      })
}

/** « Abonnement » and « Enveloppe », for what they apply to (#784, #430). */
export function MoreRows({
  item,
  draft,
  envelopes,
  following,
  detached,
  onOpen,
}: {
  /** The operation as the fields have it now (kind, amount). */
  item: TransactionDto
  draft: EditDraft
  /** Empty when « Enveloppes » is off or holds none. */
  envelopes: readonly EnvelopeSummaryDto[]
  /** « Abonnements » is on. */
  following: boolean
  /** Its receipt is being taken off (#889). */
  detached: boolean
  onOpen: (more: More) => void
}) {
  const theme = useTheme()
  const out = item.amountCents < 0
  // An expense he paid, or a transfer out to another account of his.
  const envelopeable =
    item.accountId !== null &&
    out &&
    (item.kind === 'expense' ||
      (item.kind === 'transfer' && draft.counterpartAccountId !== null)) &&
    (envelopes.length > 0 || draft.envelope !== null)
  const name = draft.envelope
    ? (envelopes.find(({ id }) => id === draft.envelope?.envelopeId)?.name ??
      '…')
    : 'Non'
  return (
    <>
      {following && item.kind === 'expense' && out && (
        <ValueRow
          icon={CalendarClock}
          color={theme.chart5}
          label="Abonnement"
          value={followValue(item, draft)}
          onPress={() => onOpen('prepaid')}
        />
      )}
      {envelopeable && (
        <ValueRow
          icon={Mail}
          color={theme.chart3}
          label="Enveloppe"
          value={name}
          onPress={() => onOpen('envelope')}
        />
      )}
      {item.receiptId !== null && (
        <ValueRow
          icon={ReceiptText}
          color={theme.chart6}
          label="Reçu"
          value={detached ? 'Détaché' : 'Joint'}
          onPress={() => onOpen('receipt')}
        />
      )}
    </>
  )
}

/**
 * « Abonnement » (#784): it comes back every month or week, or it was paid
 * upfront for a term, shown with what it comes to a month. The choice goes
 * in the draft, saved by « Enregistrer ».
 */
export function FollowPage({
  item,
  draft,
  onChange,
  onBack,
}: {
  item: TransactionDto
  draft: EditDraft
  onChange: (draft: EditDraft) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const term = draft.prepaidTermMonths
  const terms: number[] = [...PREPAID_TERMS]
  if (term && !terms.includes(term)) terms.push(term)
  terms.sort((a, b) => a - b)
  return (
    <DetailPage title="Abonnement" onBack={onBack}>
      <T size={16.5} color={theme.muted}>
        Une dépense qui revient est suivie dans « Abonnements ». Payée d’avance,
        elle compte chaque mois pour sa part.
      </T>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={term ? PREPAID : (draft.recurringCadence ?? NONE)}
          onChange={(value) =>
            onChange({
              ...draft,
              recurringCadence:
                value === 'monthly' || value === 'weekly' ? value : null,
              prepaidTermMonths:
                value === PREPAID
                  ? (item.prepaidSuggestion?.termMonths ?? DEFAULT_TERM)
                  : null,
            })
          }
          options={[
            { value: 'monthly', label: 'Chaque mois' },
            { value: 'weekly', label: 'Chaque semaine' },
            { value: PREPAID, label: 'Payé d’avance' },
            { value: NONE, label: 'Non', note: 'Elle n’est pas suivie' },
          ]}
        />
      </Card>
      {term !== null && (
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            value={String(term)}
            onChange={(value) =>
              onChange({ ...draft, prepaidTermMonths: Number(value) })
            }
            options={terms.map((months) => ({
              value: String(months),
              label: `${months} mois`,
              note: `${formatCents(
                prepaidMonthlyCents(Math.abs(item.amountCents), months),
              )} / mois`,
            }))}
          />
        </Card>
      )}
    </DetailPage>
  )
}

/**
 * « Enveloppe » (#430): the envelope that pays this expense, or whose money
 * follows this transfer to the other account. Empty amount: all it can.
 */
export function EnvelopePage({
  item,
  value,
  envelopes,
  onChange,
  onBack,
}: {
  item: TransactionDto
  value: EditDraft['envelope']
  envelopes: readonly EnvelopeSummaryDto[]
  onChange: (value: EditDraft['envelope']) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const transfer = item.kind === 'transfer'
  // What it holds on this account; the amount attached is back in it.
  const heldHere = (envelope: EnvelopeSummaryDto) =>
    (envelope.accounts.find((a) => a.accountId === item.accountId)
      ?.amountCents ?? 0) +
    (item.envelopeId === envelope.id ? (item.envelopeAmountCents ?? 0) : 0)
  const chosen = envelopes.find(({ id }) => id === value?.envelopeId)
  return (
    <DetailPage title="Enveloppe" onBack={onBack}>
      <T size={16.5} color={theme.muted}>
        {transfer
          ? 'L’argent de l’enveloppe suit ce virement sur l’autre compte.'
          : 'L’enveloppe paie cette dépense. Elle reste dans sa catégorie.'}
      </T>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={value?.envelopeId ?? NONE}
          onChange={(id) =>
            onChange(id === NONE ? null : { envelopeId: id, amount: '' })
          }
          options={[
            ...envelopes.map((envelope) => ({
              value: envelope.id,
              label: envelope.name,
              icon: Mail,
              color: envelope.color ?? theme.primary,
              cents: heldHere(envelope),
              note:
                envelope.id === value?.envelopeId
                  ? `${formatCents(heldHere(envelope))} sur ce compte`
                  : undefined,
              disabled: heldHere(envelope) <= 0,
            })),
            { value: NONE, label: 'Non', icon: X, color: theme.muted },
          ]}
        />
      </Card>
      {value && chosen && (
        <Card
          style={{
            minHeight: 60,
            paddingLeft: 16,
            paddingRight: 8,
            gap: 10,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <T size={18} style={{ flex: 1 }} numberOfLines={2}>
            {transfer ? 'Part de l’enveloppe' : 'Payé par l’enveloppe'}
          </T>
          <AmountBox
            label={transfer ? 'Part de l’enveloppe' : 'Payé par l’enveloppe'}
            value={value.amount}
            placeholder={centsToInput(
              Math.min(Math.abs(item.amountCents), heldHere(chosen)),
            )}
            onChange={(amount) => onChange({ ...value, amount })}
          />
        </Card>
      )}
      {value && (
        <T size={15.5} color={theme.muted}>
          {transfer
            ? 'Vide : tout ce qu’elle a sur ce compte, au plus le virement.'
            : 'Vide : tout ce qu’elle peut. Le reste compte sur le budget du mois.'}
        </T>
      )}
    </DetailPage>
  )
}

/**
 * « Reçu » (#889): the photo kept in the vault with this expense. It is
 * read in Documents, behind the vault's lock (#1343), and can be taken off
 * here.
 */
export function ReceiptPage({
  detached,
  onChange,
  onView,
  onBack,
}: {
  detached: boolean
  onChange: (detached: boolean) => void
  /** Leaves the panel for the receipt's page. */
  onView: () => void
  onBack: () => void
}) {
  const theme = useTheme()
  return (
    <DetailPage title="Reçu" onBack={onBack}>
      <T size={16.5} color={theme.muted}>
        {detached
          ? 'Le reçu sera détaché à l’enregistrement. Il reste dans vos documents.'
          : 'Un reçu est joint à cette opération, gardé dans le coffre.'}
      </T>
      {!detached && (
        <Button
          kind="quiet"
          icon={ReceiptText}
          label="Voir le reçu"
          onPress={onView}
        />
      )}
      {detached ? (
        <Button
          kind="quiet"
          icon={Undo2}
          label="Garder le reçu"
          onPress={() => {
            haptic.key()
            onChange(false)
          }}
        />
      ) : (
        <Button
          kind="danger"
          icon={Trash2}
          label="Détacher le reçu"
          onPress={() => {
            haptic.key()
            onChange(true)
          }}
        />
      )}
    </DetailPage>
  )
}
