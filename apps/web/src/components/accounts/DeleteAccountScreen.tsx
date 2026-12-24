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
import { toast } from 'sonner'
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
import { isInvestmentType } from '@capi/shared/accounts'

const COUNT = new Intl.NumberFormat('fr-FR')

/** What goes with the account, a row per kind of data it has (#297). */
function deletedWith(
  preview: AccountDeletionPreviewDto,
  account: Pick<AccountDto, 'type'>,
) {
  const kinds: [number, string, LucideIcon, string][] = [
    [preview.transactions, 'Opérations', ReceiptIcon, 'var(--chart-1)'],
    [preview.imports, 'Imports', FileTextIcon, 'var(--chart-7)'],
    [
      preview.snapshots,
      isInvestmentType(account.type) ? 'Valeurs' : 'Soldes enregistrés',
      WalletIcon,
      'var(--chart-6)',
    ],
    [preview.cryptoHoldings, 'Avoirs crypto', BitcoinIcon, 'var(--chart-2)'],
    [
      preview.positionStatements,
      'Relevés de lignes',
      ChartLineIcon,
      'var(--chart-8)',
    ],
    [preview.dividends, 'Dividendes', CoinsIcon, 'var(--chart-3)'],
    [preview.walletKeys, 'Clés de wallet', KeyRoundIcon, 'var(--chart-4)'],
    [preview.recurringItems, 'Abonnements', RepeatIcon, 'var(--chart-5)'],
    [preview.rules, 'Règles', ListChecksIcon, 'var(--chart-4)'],
  ]
  return kinds.filter(([n]) => n > 0)
}

/** Typed names match whatever the case and spacing (iOS capitalises). */
function sameName(typed: string, name: string): boolean {
  const normalize = (s: string) =>
    s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR')
  return normalize(typed) !== '' && normalize(typed) === normalize(name)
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
      {kinds.map(([n, label, icon, color]) => (
        <FactLine key={label} icon={icon} color={color}>
          <span className="min-w-0 flex-1">{label}</span>
          <span className="pr-1 font-semibold tabular-nums">
            {COUNT.format(n)}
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
    toast.success(`Compte « ${account.name} » supprimé`)
    await onDeleted()
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (matches && preview.isSuccess && !deleting) void remove()
  }

  const closedMonths = preview.data?.closedMonths ?? 0

  return (
    <>
      <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
        <FormSheetBody className="pt-1 pb-2">
          <div aria-live="polite" className="space-y-3">
            <DeletedData preview={preview} account={account} />
            {closedMonths > 0 && (
              <p className="text-muted-foreground px-1 text-sm">
                {closedMonths === 1
                  ? 'Le mois clôturé garde ses chiffres.'
                  : `Les ${COUNT.format(closedMonths)} mois clôturés gardent leurs chiffres.`}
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
