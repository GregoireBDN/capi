import {
  Button,
  cn,
  ConfirmDialog,
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CoinsIcon,
  InfoIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { DividendDto, DividendsDto } from '#/api/types.gen'
import type { AccountDetail } from '#/components/account-core'
import { todayInParis } from '#/components/dates'
import { centsToInput, parseAmountToCents } from '#/components/amount'
import { AmountDateSheet } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { DIVIDED_LIST, ROW_BUTTON } from '#/lib/row-list'
import { shortName } from './lines'
import {
  createDividend,
  dividendsQuery,
  positionKeys,
  positionsQuery,
  removeDividend,
  updateDividend,
} from './queries'
import { dividendErrors } from './dividend-errors'

/**
 * A compte-titres' own facts (#414), at the end of its summary like a PEA's
 * ceiling and 5 years: the dividends of the last twelve months, and that its
 * gains are taxed when sold. Information only: no tax is computed.
 */
export function SecuritiesFacts({ accountId }: { accountId: string }) {
  const dividends = useQuery(dividendsQuery(accountId))
  const data = dividends.data
  return (
    <div className="space-y-2 pt-4">
      {data && (
        <p className="flex items-baseline gap-x-3 text-sm">
          <span className="text-muted-foreground min-w-0 break-normal">
            Dividendes sur 12 mois
          </span>
          <span
            className={cn(
              'ml-auto shrink-0 whitespace-nowrap tabular-nums',
              data.last12MonthsCents > 0
                ? 'font-semibold'
                : 'text-muted-foreground',
            )}
          >
            {data.last12MonthsCents > 0
              ? formatCents(data.last12MonthsCents)
              : 'Aucun'}
          </span>
        </p>
      )}
      <p className="text-muted-foreground flex items-start gap-1.5 text-xs">
        <InfoIcon aria-hidden className="mt-px size-3.5 shrink-0" />
        Les plus-values ne sont imposées qu’à la vente.
      </p>
    </div>
  )
}

/**
 * « Dividendes » (#414): a row of « Plus d’informations » whose panel lists
 * them newest first with their totals, a tap opening one to correct or
 * delete, and adding one. Absent on an archived account without any.
 */
export function useDividendsDetail({
  accountId,
  enabled,
  writable,
}: {
  accountId: string
  /** Only a compte-titres has dividends. */
  enabled: boolean
  /** Not on an archived account. */
  writable: boolean
}): AccountDetail | null {
  const dividends = useQuery({ ...dividendsQuery(accountId), enabled })
  const data = dividends.data
  if (!enabled || !data) return null
  if (data.dividends.length === 0 && !writable) return null
  const editor = (back: () => void, dividend?: DividendDto) => (
    <DividendSheet
      open
      onOpenChange={(open) => !open && back()}
      accountId={accountId}
      dividend={dividend}
      today={todayInParis()}
    />
  )
  const latest = data.dividends.at(0)
  return {
    id: 'dividends',
    icon: CoinsIcon,
    label: 'Dividendes',
    summary: latest
      ? `${data.dividends.length} · dernier le ${formatShortDay(latest.paidOn, todayInParis().slice(0, 4))}`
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
        <Button
          outline
          variant="secondary"
          className="w-full"
          iconStart={<PlusIcon />}
          onClick={onAdd}
        >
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
          <ul className={DIVIDED_LIST} aria-label="Dividendes">
            {data.dividends.map((dividend) => {
              const row =
                'flex items-center gap-3 px-2 py-2.5 text-left text-sm'
              const details = <DividendDetails dividend={dividend} />
              return (
                <li key={dividend.id}>
                  {onEdit ? (
                    <button
                      type="button"
                      aria-label={`Modifier le dividende du ${formatCalendarDate(dividend.paidOn)}`}
                      onClick={() => onEdit(dividend)}
                      className={cn(ROW_BUTTON, row)}
                    >
                      {details}
                      <PencilIcon
                        aria-hidden
                        className="text-muted-foreground size-4 shrink-0"
                      />
                    </button>
                  ) : (
                    <div className={row}>{details}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}

function DividendDetails({ dividend }: { dividend: DividendDto }) {
  return (
    // The amount goes under the date when both don't fit side by side.
    <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-1">
      <div className="min-w-[7rem] flex-1">
        <p className="font-medium whitespace-nowrap">
          {formatCalendarDate(dividend.paidOn)}
        </p>
        {dividend.securityName && (
          <p className="text-muted-foreground text-xs break-normal">
            {shortName(dividend.securityName)}
          </p>
        )}
      </div>
      <p className="ml-auto font-medium whitespace-nowrap tabular-nums">
        {formatCents(dividend.amountCents)}
      </p>
    </div>
  )
}

/** A dividend typed from the broker's notice: added, corrected, deleted. */
export function DividendSheet({
  open,
  onOpenChange,
  accountId,
  dividend,
  today,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** The dividend to change, or undefined to add one. */
  dividend?: DividendDto
  today: string
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const options = useDividendLines(accountId, open, dividend)
  const [paidOn, setPaidOn] = useState(today)
  const [amount, setAmount] = useState('')
  const [isin, setIsin] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setPaidOn(dividend?.paidOn ?? today)
    setAmount(dividend ? centsToInput(dividend.amountCents) : '')
    setIsin(dividend?.isin ?? '')
  }, [open, dividend, today])

  const errors = dividendErrors({ paidOn, amount }, today)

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
        isin: isin === '' ? null : isin,
      }
      return dividend
        ? updateDividend(accountId, dividend.id, body)
        : createDividend(accountId, body)
    },
    onSuccess: (saved) =>
      done(saved, dividend ? 'Dividende modifié' : 'Dividende ajouté'),
    onError: () => toast.error('Impossible d’enregistrer le dividende.'),
  })
  const remove = useMutation({
    mutationFn: () => removeDividend(accountId, dividend!.id),
    onSuccess: (saved) => {
      setConfirmOpen(false)
      done(saved, 'Dividende supprimé')
    },
    onError: () => toast.error('Impossible de supprimer le dividende.'),
  })

  return (
    <>
      <AmountDateSheet
        open={open}
        onClose={() => onOpenChange(false)}
        title={dividend ? 'Modifier le dividende' : 'Ajouter un dividende'}
        description="Le montant net reçu, d’après l’avis de votre courtier."
        amount={{
          label: 'Montant net',
          value: amount,
          onChange: setAmount,
          // An empty new form isn't wrong.
          error: amount.trim() === '' ? undefined : errors.amount,
        }}
        day={{ value: paidOn, onChange: setPaidOn }}
        today={today}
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
      >
        <Field>
          <FieldLabel htmlFor={`${id}-line`}>Ligne</FieldLabel>
          <NativeSelect
            id={`${id}-line`}
            className="w-full"
            value={isin}
            onChange={(event) => setIsin(event.target.value)}
          >
            <NativeSelectOption value="">Non précisée</NativeSelectOption>
            {options.map((option) => (
              <NativeSelectOption key={option.isin} value={option.isin}>
                {shortName(option.name)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </AmountDateSheet>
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

/** The account's lines, and the dividend's own security if it was sold. */
function useDividendLines(
  accountId: string,
  enabled: boolean,
  dividend: DividendDto | undefined,
): { isin: string; name: string }[] {
  const positions = useQuery({ ...positionsQuery(accountId), enabled })
  const lines = (positions.data?.lines ?? []).map(({ isin, name }) => ({
    isin,
    name,
  }))
  if (
    dividend?.isin &&
    dividend.securityName &&
    !lines.some((line) => line.isin === dividend.isin)
  ) {
    lines.push({ isin: dividend.isin, name: dividend.securityName })
  }
  return lines
}
