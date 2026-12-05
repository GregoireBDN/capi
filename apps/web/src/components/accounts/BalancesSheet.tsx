import {
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { AccountDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import { LARGE_AMOUNT_CENTS } from '#/components/amount/signed-amount'
import { useSignedText } from '#/components/amount/use-signed-text'
import {
  editorSide,
  FORM_SHEET_FORM,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets/form-sheet'
import { formatCents } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { plural } from '#/lib/plural'
import { parseAmountToCents } from './amount'
import { todayInParis } from './dates'
import { snapshotErrorMessage } from './errors'
import {
  afterAccountsChanged,
  afterSnapshotsChanged,
  saveSnapshot,
} from './queries'

/** The open « Solde seul » accounts (#775), in their order. */
export function balanceOnlyAccounts(accounts: readonly AccountDto[]) {
  return accounts.filter(
    (account) => account.balanceOnly && account.archivedAt === null,
  )
}

/**
 * « Mes soldes » (#775, the owner's « B · Par compte + Mes soldes »): every
 * « Solde seul » account on one screen, its last balance under its name and
 * a field for today's. Only the fields typed are saved, each as the
 * account's balance at the end of today. Opened from « À faire » once a
 * month, or from Patrimoine.
 */
export function BalancesSheet({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The « Solde seul » accounts (`balanceOnlyAccounts`). */
  accounts: readonly AccountDto[]
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const today = todayInParis()
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!open) return
    setTyped({})
    setSubmitted(false)
  }, [open])

  const entries = accounts.flatMap((account) => {
    const text = (typed[account.id] as string | undefined)?.trim() ?? ''
    if (text === '' || text === '-') return []
    return [{ account, cents: parseAmountToCents(text) }]
  })
  const invalid = new Set(
    entries.filter((e) => e.cents === null).map((e) => e.account.id),
  )

  const save = useMutation({
    mutationFn: async () => {
      // Each balance is its own: one that fails leaves the others saved.
      const results = await Promise.allSettled(
        entries.map(({ account, cents }) =>
          saveSnapshot(account.id, today, {
            valueCents: cents!,
            contributionsCents: null,
            note: null,
          }),
        ),
      )
      const failed = results.find(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      )
      const saved = results.filter((r) => r.status === 'fulfilled').length
      return { saved, failed }
    },
    onSuccess: async ({ saved, failed }) => {
      await Promise.all([
        afterAccountsChanged(queryClient),
        afterSnapshotsChanged(queryClient),
      ])
      if (failed) {
        toast.error(snapshotErrorMessage(failed.reason))
        return
      }
      toast.success(`${plural(saved, 'solde')} à jour`)
      onOpenChange(false)
    },
  })

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (entries.length > 0 && invalid.size === 0) save.mutate()
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar
          title="Mes soldes"
          description={`Au ${formatShortDay(today, today.slice(0, 4))}`}
          action={
            <SheetBarAction
              type="submit"
              form={`${id}-form`}
              label="Enregistrer"
              loading={save.isPending}
              disabled={entries.length === 0}
            />
          }
        />
        <form
          id={`${id}-form`}
          noValidate
          onSubmit={submit}
          className={FORM_SHEET_FORM}
        >
          <FormSheetBody>
            <ul className="space-y-3" aria-label="Soldes à mettre à jour">
              {accounts.map((account) => (
                <BalanceRow
                  key={account.id}
                  id={`${id}-${account.id}`}
                  account={account}
                  value={typed[account.id] ?? ''}
                  invalid={submitted && invalid.has(account.id)}
                  onChange={(text) =>
                    setTyped((current) => ({ ...current, [account.id]: text }))
                  }
                />
              ))}
            </ul>
          </FormSheetBody>
        </form>
      </SheetContent>
    </Sheet>
  )
}

/** One account: its name and last balance, then today's in a field. */
function BalanceRow({
  id,
  account,
  value,
  invalid,
  onChange,
}: {
  id: string
  account: AccountDto
  value: string
  invalid: boolean
  onChange: (text: string) => void
}) {
  const field = useSignedText(value, onChange)
  return (
    <li className="flex items-center gap-3">
      <label htmlFor={id} className="min-w-0 flex-1">
        <span className="block truncate font-medium">{account.name}</span>
        <span className="text-muted-foreground block truncate text-xs tabular-nums">
          {account.balanceCents === null
            ? 'aucun solde'
            : formatCents(account.balanceCents)}
        </span>
      </label>
      <AmountField
        maxCents={LARGE_AMOUNT_CENTS}
        id={id}
        groupClassName="w-[7.5rem] shrink-0"
        placeholder={
          account.balanceCents === null
            ? '0,00'
            : formatCents(account.balanceCents).replace(/\s?€$/, '')
        }
        aria-invalid={invalid}
        {...field}
      />
    </li>
  )
}
