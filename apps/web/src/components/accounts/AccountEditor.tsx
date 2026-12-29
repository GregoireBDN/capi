import { Button } from '@capi/ui'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto, AccountType } from '#/api/types.gen'
import type { AccountOrigin } from '#/components/account-core'
import { useRegisterPageAction } from '#/components/app-shell'
import { CryptoSourceFields } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { HalfFormSheet } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { ArchiveAccountPage, AccountTypePage } from './account-editor-pages'
import {
  initialValues,
  picksCryptoProvider,
  suggestedName,
  validate,
} from './account-form'
import type { FormErrors, FormValues } from './account-form'
import { AccountFormRows } from './AccountFormRows'
import { AccountIdentityCard } from './AccountIdentityCard'
import { DeleteAccountScreen } from './DeleteAccountScreen'
import { useAccountActions, useCreateAccount } from './use-account-actions'

interface AccountEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Rename or archive this account, or create one when undefined. */
  account?: AccountDto
  /** The type when creating: the list of types is skipped. */
  defaultType?: AccountType
  /** « Ajouter un placement » (#1278): the list offers the investments alone. */
  only?: 'investments'
  /** The page it is opened on: the new account page's way back (#324). */
  from?: AccountOrigin
}

/** What takes the form's place in the panel; null, the form itself. */
type EditorPage = 'type' | 'archive' | 'delete' | null

/** The form's values, new on every opening, and what is wrong with them. */
function useAccountForm({
  open,
  account,
  defaultType,
}: {
  open: boolean
  account: AccountDto | undefined
  defaultType: AccountType
}) {
  const today = currentDay()
  const [values, setValues] = useState<FormValues>(() =>
    initialValues(account, defaultType, today),
  )
  const [nameTouched, setNameTouched] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [keyError, setKeyError] = useState<string>()

  useEffect(() => {
    if (!open) return
    setValues(initialValues(account, defaultType, currentDay()))
    setNameTouched(false)
    setSubmitted(false)
    setKeyError(undefined)
  }, [open, account, defaultType])

  const errors = validate(values, today, account === undefined)
  const shown: FormErrors = submitted
    ? { ...errors, ...(keyError && { walletKeysError: keyError }) }
    : {}

  return {
    today,
    values,
    shown,
    setKeyError,
    set: (patch: Partial<FormValues>) =>
      setValues((current) => ({ ...current, ...patch })),
    rename: (name: string) => {
      setNameTouched(true)
      setValues((current) => ({ ...current, name }))
    },
    /** Changes what the name is proposed from, and the name if not typed. */
    choose: (patch: Partial<FormValues>) => {
      if ('walletKeys' in patch || 'cryptoKind' in patch) setKeyError(undefined)
      setValues((current) => {
        const next = { ...current, ...patch }
        return nameTouched ? next : { ...next, name: suggestedName(next) }
      })
    },
    /** Shows what is wrong; true when nothing is. */
    check: () => {
      setSubmitted(true)
      return Object.keys(errors).length === 0
    },
  }
}

/**
 * The one form of an account, new or edited (#1276): a half panel with the
 * account's coloured card (its name, its bank, its balance), then a white card
 * of rows. A new account starts from the list of types, ‹ goes back to it;
 * « Archiver » and « Supprimer » are pages of the same panel too. A new PEA,
 * life insurance or employee savings account can take its current value right
 * away; a new account then opens its page (crypto: to add the first holdings).
 */
export function AccountEditor({
  open,
  onOpenChange,
  account,
  defaultType,
  only,
  from = 'accounts',
}: AccountEditorProps) {
  const id = useId()
  const creating = account === undefined
  const firstPage = creating && !defaultType ? 'type' : null
  const [page, setPage] = useState<EditorPage>(firstPage)
  // Before the panel is drawn, or it would open at the last page's height.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setPage(firstPage)
  }
  const form = useAccountForm({
    open,
    account,
    defaultType: defaultType ?? 'checking',
  })
  const { values, shown, today, set } = form

  const close = () => onOpenChange(false)
  const create = useCreateAccount({
    from,
    onClose: close,
    onKeyError: form.setKeyError,
  })
  const { save, archive, afterDelete } = useAccountActions(account, close)

  function submit() {
    if (!form.check()) return
    if (creating) create.mutate(values)
    else save.mutate(values)
  }

  function shownPage(): HalfSheetPage | undefined {
    const onBack = () => setPage(null)
    if (page === 'type')
      return {
        title: only ? 'Quel placement ?' : 'Quel compte ?',
        content: (
          <AccountTypePage
            only={only}
            onPick={(type) => {
              form.choose({ type })
              setPage(null)
            }}
          />
        ),
      }
    if (!account || !page) return undefined
    if (page === 'archive')
      return {
        title: `Archiver « ${account.name} » ?`,
        onBack,
        content: (
          <ArchiveAccountPage
            loading={archive.isPending}
            onArchive={() => archive.mutate(true)}
          />
        ),
      }
    return {
      title: `Supprimer «\u00a0${account.name}\u00a0»\u00a0?`,
      onBack,
      content: (
        <DeleteAccountScreen account={account} onDeleted={afterDelete} />
      ),
    }
  }

  const archived = account?.archivedAt != null
  return (
    <HalfFormSheet
      open={open}
      onClose={close}
      title={
        creating ? (only ? 'Nouveau placement' : 'Nouveau compte') : 'Compte'
      }
      description="Son nom, son établissement et son suivi."
      disabled={archive.isPending}
      loading={create.isPending || save.isPending}
      onSubmit={submit}
      onBack={creating ? () => setPage('type') : undefined}
      page={shownPage()}
      second={
        creating
          ? undefined
          : [
              {
                icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
                label: archived ? 'Réactiver' : 'Archiver',
                variant: 'secondary',
                disabled: archive.isPending,
                onClick: () =>
                  archived ? archive.mutate(false) : setPage('archive'),
              },
              {
                icon: Trash2Icon,
                label: 'Supprimer',
                name: 'Supprimer le compte',
                variant: 'danger',
                disabled: archive.isPending,
                onClick: () => setPage('delete'),
              },
            ]
      }
    >
      <AccountIdentityCard
        values={values}
        account={account}
        shown={shown}
        onName={form.rename}
        set={set}
      />
      <AccountFormRows
        id={id}
        values={values}
        shown={shown}
        set={set}
        today={today}
        creating={creating}
      />
      {picksCryptoProvider(values, creating) && (
        <CryptoSourceFields
          id={id}
          values={values}
          errors={shown}
          onChange={form.choose}
          withSource
        />
      )}
    </HalfFormSheet>
  )
}

/** "Nouveau compte" button that opens the account editor. */
export function NewAccountButton({
  label = 'Nouveau compte',
  defaultType,
  only,
  size,
  outline,
  ghost = false,
  icon = <PlusIcon />,
  className,
  from,
  inPageMenu = false,
}: {
  label?: string
  defaultType?: AccountType
  only?: 'investments'
  size?: 'sm'
  outline?: boolean
  /** The small ghost button of an empty state's second way. */
  ghost?: boolean
  /** Defaults to « + ». */
  icon?: ReactNode
  className?: string
  /** The page it is on: the new account page's way back (#324). */
  from?: AccountOrigin
  /**
   * In the page's « ⋮ » menu rather than a button (#386), inside the shell.
   */
  inPageMenu?: boolean
}) {
  const [open, setOpen] = useState(false)
  const inMenu = useRegisterPageAction(
    inPageMenu
      ? { label, icon, primary: !outline, onSelect: () => setOpen(true) }
      : null,
  )
  return (
    <>
      {!(inPageMenu && inMenu) && (
        <Button
          iconStart={icon}
          className={className}
          size={size}
          outline={outline}
          ghost={ghost}
          variant={outline ? 'secondary' : undefined}
          onClick={() => setOpen(true)}
        >
          {label}
        </Button>
      )}
      <AccountEditor
        open={open}
        onOpenChange={setOpen}
        defaultType={defaultType}
        only={only}
        from={from}
      />
    </>
  )
}
