import { Button, ConfirmDialog, IconDisc } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2Icon, CoinsIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountType, DividendDto, DividendsDto } from '#/api/types.gen'
import { FactRow } from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { currentDay } from '@capi/shared/calendar'
import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { accountBadge, DatedAmountList } from '#/components/shared'
import { MoneySheet } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { dividendFacts } from '@capi/shared/panel-facts'
import { dividendErrors, shortName, tickerOf } from '@capi/shared/positions'
import { lineColor } from './lines'
import {
  createDividend,
  dividendsQuery,
  positionKeys,
  positionsQuery,
  removeDividend,
  updateDividend,
} from './queries'

/**
 * A compte-titres' own fact (#414), a row of its summary card like a PEA's
 * ceiling and 5 years (#1340): the dividends of the last twelve months.
 * Information only: no tax is computed.
 */
export function SecuritiesFacts({ accountId }: { accountId: string }) {
  const dividends = useQuery(dividendsQuery(accountId))
  const data = dividends.data
  if (!data) return null
  return (
    <FactRow icon={CoinsIcon} color="var(--chart-4)" label="Dividendes">
      {data.last12MonthsCents > 0 ? (
        <>
          {formatCents(data.last12MonthsCents)}{' '}
          <span className="text-muted-foreground font-normal">sur 1 an</span>
        </>
      ) : (
        <span className="text-muted-foreground font-normal">Aucun</span>
      )}
    </FactRow>
  )
}

/**
 * « Dividendes » (#414): a row of « Plus d’informations » whose panel lists
 * them newest first with their totals, a tap opening one to correct or
 * delete, and adding one. Absent on an archived account without any.
 */
export function useDividendsDetail({
  account,
  enabled,
  writable,
}: {
  account: DividendAccount
  /** Only a compte-titres has dividends. */
  enabled: boolean
  /** Not on an archived account. */
  writable: boolean
}): AccountDetail | null {
  const dividends = useQuery({ ...dividendsQuery(account.id), enabled })
  const data = dividends.data
  if (!enabled || !data) return null
  if (data.dividends.length === 0 && !writable) return null
  const editor = (back: () => void, dividend?: DividendDto) => (
    <DividendSheet
      open
      onOpenChange={(open) => !open && back()}
      account={account}
      dividend={dividend}
      today={currentDay()}
    />
  )
  const latest = data.dividends.at(0)
  return {
    id: 'dividends',
    icon: CoinsIcon,
    label: 'Dividendes',
    summary: latest
      ? `${data.dividends.length} · dernier le ${formatShortDay(latest.paidOn, currentDay().slice(0, 4))}`
      : 'aucun',
    description:
      'Ce que vos lignes vous ont versé, d’après les avis de votre courtier. Pour information : ils ne changent ni la valeur ni le montant investi.',
    content: (panel) => (
      <DividendList
        data={data}
        onAdd={writable ? () => panel.edit((back) => editor(back)) : undefined}
        onEdit={
          writable
            ? (dividend) => panel.edit((back) => editor(back, dividend))
            : undefined
        }
      />
    ),
  }
}

function DividendList({
  data,
  onAdd,
  onEdit,
}: {
  data: DividendsDto
  onAdd?: () => void
  onEdit?: (dividend: DividendDto) => void
}) {
  return (
    <>
      {onAdd && (
        <Button className="w-full" iconStart={<PlusIcon />} onClick={onAdd}>
          Ajouter un dividende
        </Button>
      )}
      {data.dividends.length > 0 && (
        <>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Sur 12 mois</dt>
              <dd className="font-semibold whitespace-nowrap tabular-nums">
                {formatCents(data.last12MonthsCents)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Au total</dt>
              <dd className="font-semibold whitespace-nowrap tabular-nums">
                {formatCents(data.totalCents)}
              </dd>
            </div>
          </dl>
          <DatedAmountList
            label="Dividendes"
            rows={data.dividends.map((dividend) => ({
              id: dividend.id,
              day: formatCalendarDate(dividend.paidOn),
              note: dividend.securityName && shortName(dividend.securityName),
              amount: formatCents(dividend.amountCents),
              editName: `Modifier le dividende du ${formatCalendarDate(dividend.paidOn)}`,
            }))}
            onEdit={
              onEdit &&
              ((id) => onEdit(data.dividends.find((d) => d.id === id)!))
            }
          />
        </>
      )}
    </>
  )
}

/** The compte-titres the dividends are of. */
interface DividendAccount {
  id: string
  name: string
  type: AccountType
}

/** No line named: the broker's notice does not always say. */
const NO_LINE = ''

/**
 * A dividend typed from the broker's notice: added, corrected, deleted. Its
 * card shows the security that paid it once it is chosen, the account until
 * then (#1631).
 */
export function DividendSheet({
  open,
  onOpenChange,
  account,
  dividend,
  today,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: DividendAccount
  /** The dividend to change, or undefined to add one. */
  dividend?: DividendDto
  today: string
}) {
  const queryClient = useQueryClient()
  const accountId = account.id
  const options = useDividendLines(accountId, open, dividend)
  const known = useQuery({ ...dividendsQuery(accountId), enabled: open }).data
  const [paidOn, setPaidOn] = useState(today)
  const [amount, setAmount] = useState('')
  const [isin, setIsin] = useState(NO_LINE)
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setPaidOn(dividend?.paidOn ?? today)
    setAmount(dividend ? centsToInput(dividend.amountCents) : '')
    setIsin(dividend?.isin ?? NO_LINE)
  }, [open, dividend, today])

  const errors = dividendErrors({ paidOn, amount }, today)
  const line = options.find((option) => option.isin === isin)

  const done = (saved: DividendsDto, message: string) => {
    queryClient.setQueryData(positionKeys.dividends(accountId), saved)
    toast.success(message)
    onOpenChange(false)
  }
  const save = useMutation({
    mutationFn: () => {
      const body = {
        paidOn,
        amountCents: parseAmountToCents(amount)!,
        isin: isin === NO_LINE ? null : isin,
      }
      return dividend
        ? updateDividend(accountId, dividend.id, body)
        : createDividend(accountId, body)
    },
    onSuccess: (saved) =>
      done(saved, dividend ? 'Dividende modifié' : 'Dividende ajouté'),
    onError: () => toast.error('Dividende pas enregistré, réessayez'),
  })
  const remove = useMutation({
    mutationFn: () => removeDividend(accountId, dividend!.id),
    onSuccess: (saved) => {
      setConfirmOpen(false)
      done(saved, 'Dividende supprimé')
    },
    onError: () => toast.error('Dividende pas supprimé, réessayez'),
  })

  return (
    <>
      <MoneySheet
        open={open}
        onClose={() => onOpenChange(false)}
        title={dividend ? 'Modifier le dividende' : 'Ajouter un dividende'}
        description="Le montant net reçu, d’après l’avis de votre courtier."
        badge={
          line
            ? {
                color: line.color,
                children: (
                  <span className="cap-trim tracking-tight">
                    {tickerOf(line)}
                  </span>
                ),
              }
            : accountBadge(account.type)
        }
        name={line ? shortName(line.name) : account.name}
        gesture="Dividende reçu"
        facts={dividendFacts(
          known?.dividends ?? [],
          { id: dividend?.id, paidOn, cents: parseAmountToCents(amount) },
          today,
        )}
        amount={{
          label: 'Montant net',
          value: amount,
          onChange: setAmount,
          // An empty new form isn't wrong.
          error: amount.trim() === '' ? undefined : errors.amount,
        }}
        day={{ label: 'Reçu le', value: paidOn, onChange: setPaidOn, today }}
        lists={
          options.length > 0
            ? [
                {
                  label: 'Versé par',
                  value: isin,
                  none: { id: NO_LINE, hint: 'Action ou fonds' },
                  onChange: setIsin,
                  choices: lineChoices(options),
                },
              ]
            : []
        }
        disabled={Object.keys(errors).length > 0}
        loading={save.isPending}
        second={
          dividend && {
            icon: Trash2Icon,
            label: 'Supprimer',
            name: 'Supprimer le dividende',
            variant: 'danger',
            onClick: () => setConfirmOpen(true),
          }
        }
        onSubmit={() => save.mutate()}
      />
      {dividend && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Supprimer ce dividende ?"
          description={`Le dividende du ${formatCalendarDate(dividend.paidOn)} (${formatCents(dividend.amountCents)}) ne sera plus compté.`}
          confirmLabel="Supprimer"
          variant="danger"
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
    </>
  )
}

interface DividendLine {
  isin: string
  name: string
  ticker: string | null
  color: string
}

/** « Sans préciser », then a row per line with its ticker. */
function lineChoices(lines: readonly DividendLine[]) {
  return [
    {
      id: NO_LINE,
      label: 'Sans préciser',
      icon: (
        <IconDisc size="lg">
          <Building2Icon />
        </IconDisc>
      ),
    },
    ...lines.map((line) => ({
      id: line.isin,
      label: shortName(line.name),
      icon: (
        <IconDisc
          size="lg"
          tone="tint"
          color={line.color}
          className="text-[11px] font-bold tracking-tighter"
        >
          {tickerOf(line)}
        </IconDisc>
      ),
    })),
  ]
}

/** The account's lines, and the dividend's own security if it was sold. */
function useDividendLines(
  accountId: string,
  enabled: boolean,
  dividend: DividendDto | undefined,
): DividendLine[] {
  const positions = useQuery({ ...positionsQuery(accountId), enabled })
  const lines = (positions.data?.lines ?? []).map(
    ({ isin, name, ticker }, index) => ({
      isin,
      name,
      ticker,
      color: lineColor(index),
    }),
  )
  if (
    dividend?.isin &&
    dividend.securityName &&
    !lines.some((line) => line.isin === dividend.isin)
  ) {
    lines.push({
      isin: dividend.isin,
      name: dividend.securityName,
      ticker: null,
      color: lineColor(lines.length),
    })
  }
  return lines
}
