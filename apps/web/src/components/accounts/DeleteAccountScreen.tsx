import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  SETTING_GROUP_CLASS,
  Skeleton,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import {
  BitcoinIcon,
  ChartLineIcon,
  CircleCheckIcon,
  CoinsIcon,
  FileTextIcon,
  KeyRoundIcon,
  ListChecksIcon,
  ReceiptIcon,
  RepeatIcon,
  Trash2Icon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountDeletionPreviewDto, AccountDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import {
  FORM_SHEET_FORM,
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
} from '#/components/sheets'
import { useAuth } from '#/lib/auth-context'
import { needsReauth } from '#/lib/reauth'
import {
  accountErrorMessage,
  deleteAccount,
  deletionPreviewQuery,
} from '#/components/account-core'
import { FactLine } from './FactLine'
import {
  closedMonthsWords,
  deletedWith,
  sameName,
} from '@capi/shared/account-deletion'
import type { DeletedKind } from '@capi/shared/account-deletion'

const COUNT = new Intl.NumberFormat('fr-FR')

/** Each kind of data's icon and colour (#297). */
const KIND_LOOK: Record<DeletedKind, [LucideIcon, string]> = {
  transactions: [ReceiptIcon, 'var(--chart-1)'],
  imports: [FileTextIcon, 'var(--chart-7)'],
  snapshots: [WalletIcon, 'var(--chart-6)'],
  cryptoHoldings: [BitcoinIcon, 'var(--chart-2)'],
  positionStatements: [ChartLineIcon, 'var(--chart-8)'],
  dividends: [CoinsIcon, 'var(--chart-3)'],
  walletKeys: [KeyRoundIcon, 'var(--chart-4)'],
  recurringItems: [RepeatIcon, 'var(--chart-5)'],
  rules: [ListChecksIcon, 'var(--chart-4)'],
}

/** The rows of what goes, while they load, or when they cannot. */
function DeletedData({
  preview,
  account,
}: {
  preview: UseQueryResult<AccountDeletionPreviewDto>
  account: AccountDto
}) {
  if (preview.isPending)
    return (
      <div
        className="card-surface rounded-card space-y-4 p-4"
        aria-label="Chargement"
      >
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-8 w-1/2" />
      </div>
    )
  if (preview.isError)
    return (
      <p className="text-destructive text-sm">
        Impossible de savoir ce qui sera supprimé.{' '}
        <Button
          type="button"
          variant="secondary"
          ghost
          size="sm"
          onClick={() => void preview.refetch()}
        >
          Réessayer
        </Button>
      </p>
    )
  const kinds = deletedWith(preview.data, account)
  return (
    <ul aria-label="Supprimé avec le compte" className={SETTING_GROUP_CLASS}>
      {kinds.length === 0 && (
        <FactLine icon={CircleCheckIcon} color="var(--chart-6)">
          Aucune donnée dans ce compte
        </FactLine>
      )}
      {kinds.map(({ kind, count, label }) => (
        <FactLine
          key={kind}
          icon={KIND_LOOK[kind][0]}
          color={KIND_LOOK[kind][1]}
        >
          <span className="min-w-0 flex-1">{label}</span>
          <span className="pr-1 font-semibold tabular-nums">
            {COUNT.format(count)}
          </span>
        </FactLine>
      ))}
    </ul>
  )
}

/**
 * The account editor's last screen (#297): what deleting the account removes,
 * and the account's name to type before
 * « Supprimer définitivement ». The API wants a recent sign-in: when the
 * session is older, `ReauthSheet` asks for the password or a passkey, then a
 * last press deletes.
 */
export function DeleteAccountScreen({
  account,
  onDeleted,
}: {
  account: AccountDto
  /** Called once the account is gone (closes the editor, leaves its page). */
  onDeleted: () => Promise<void> | void
}) {
  const id = useId()
  const { user } = useAuth()
  const preview = useQuery(deletionPreviewQuery(account.id))
  const [typed, setTyped] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)
  const matches = sameName(typed, account.name)

  async function remove() {
    setDeleting(true)
    try {
      await deleteAccount(account.id)
    } catch (error) {
      setDeleting(false)
      if (needsReauth(error)) setReauthOpen(true)
      else toast.error(accountErrorMessage(error))
      return
    }
    toast.success(`Compte supprimé · ${account.name}`)
    await onDeleted()
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (matches && preview.isSuccess && !deleting) void remove()
  }

  const closedMonths = closedMonthsWords(preview.data?.closedMonths ?? 0)

  return (
    <>
      <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
        <FormSheetBody className="pt-1 pb-2">
          <div aria-live="polite" className="space-y-3">
            <DeletedData preview={preview} account={account} />
            {closedMonths && (
              <p className="text-muted-foreground px-1 text-sm">
                {closedMonths}
              </p>
            )}
          </div>
          <Field data-invalid={submitted && !matches}>
            <FieldLabel htmlFor={`${id}-name`} className="px-1 text-[15px]">
              Tapez « {account.name} » pour confirmer
            </FieldLabel>
            <Input
              id={`${id}-name`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={account.name}
              value={typed}
              aria-invalid={submitted && !matches}
              onChange={(event) => setTyped(event.target.value)}
            />
            {submitted && !matches && (
              <FieldError>Le nom ne correspond pas.</FieldError>
            )}
          </Field>
        </FormSheetBody>
        <FormSheetFooter>
          <Button
            type="submit"
            variant="danger"
            className={FORM_SHEET_KEY}
            disabled={!matches || !preview.isSuccess}
            loading={deleting}
          >
            {!deleting && <Trash2Icon aria-hidden />}
            Supprimer définitivement
          </Button>
        </FormSheetFooter>
      </form>
      {/* Outside the form: React submit events bubble through portals. */}
      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={user?.email ?? ''}
        purpose={`supprimer « ${account.name} »`}
        continueLabel="Supprimer définitivement"
        continueDescription={`Dernière étape : « ${account.name} » et ses données seront définitivement supprimés.`}
        continueVariant="danger"
        onContinue={() => {
          setReauthOpen(false)
          void remove()
        }}
      />
    </>
  )
}
