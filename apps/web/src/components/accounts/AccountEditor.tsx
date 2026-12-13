import { useRegisterPageAction } from '#/components/app-shell'
import {
  Button,
  ChoiceTiles,
  ConfirmDialog,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
  Input,
  NativeSelect,
  NativeSelectOption,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { useSignedText, parseAmountToCents } from '#/components/amount'
import type { AccountDto, AccountType } from '#/api/types.gen'
import {
  CryptoSourceFields,
  cryptoProviderName,
  cryptoSourceBody,
  EMPTY_CRYPTO_SOURCE,
  validateCryptoSource,
  walletKeyErrorMessage,
} from '#/components/crypto'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_FORM,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { ROUTES } from '#/lib/routes'
import {
  accountLinkSearch,
  accountErrorMessage,
  afterAccountsChanged,
  accountKeys,
  afterSnapshotsChanged,
  createAccount,
  saveSnapshot,
  updateAccount,
} from '#/components/account-core'
import type { AccountOrigin } from '#/components/account-core'
import { previousDay, todayInParis } from '#/components/dates'
import { DeleteAccountScreen } from './DeleteAccountScreen'
import {
  ACCOUNT_TYPE_OPTIONS,
  FOLLOW_OPTIONS,
  NAME_MAX,
  optionOf,
  picksCryptoProvider,
  startsWithBalance,
  startsWithValue,
  suggestedName,
  takesFollow,
} from './account-form'
import type { FormErrors, FormValues } from './account-form'
import {
  CryptoSourceInfo,
  EndSection,
  StartingValueFields,
} from './AccountEditorParts'

export { ACCOUNT_TYPE_OPTIONS } from './account-form'

function validate(values: FormValues, today: string, creating: boolean) {
  const errors: FormErrors = {}
  const name = values.name.trim()
  if (name === '') errors.name = 'Indiquez un nom'
  else if (name.length > NAME_MAX) errors.name = '100 caractères maximum'
  if (values.institution.trim().length > NAME_MAX)
    errors.institution = '100 caractères maximum'
  if (picksCryptoProvider(values, creating))
    Object.assign(errors, validateCryptoSource(values, { withSource: true }))
  if (creating && takesFollow(values.type) && values.follow === 'balance') {
    if (values.value.trim() !== '' && parseAmountToCents(values.value) === null)
      errors.value = 'Montant invalide (ex. 1 234,56)'
    return errors
  }
  if (creating && startsWithBalance(values.type)) {
    const cents =
      values.value.trim() === '' ? 0 : parseAmountToCents(values.value)
    if (cents === null) errors.value = 'Montant invalide (ex. 45,60)'
    else if (cents < 0) errors.value = 'Le solde ne peut pas être négatif'
    return errors
  }
  if (!creating || !startsWithValue(values.type)) return errors
  if (values.value.trim() !== '') {
    const cents = parseAmountToCents(values.value)
    if (cents === null) errors.value = 'Montant invalide (ex. 12 345,67)'
    else if (cents < 0) errors.value = 'La valeur ne peut pas être négative'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date))
      errors.date = 'Indiquez une date'
    else if (values.date > today)
      errors.date = 'La date ne peut pas être dans le futur'
  }
  if (
    values.contributions.trim() !== '' &&
    parseAmountToCents(values.contributions) === null
  )
    errors.contributions = 'Montant invalide (ex. 10 000)'
  return errors
}

interface AccountEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Rename or archive this account, or create one when undefined. */
  account?: AccountDto
  /** Preselected type when creating. */
  defaultType?: AccountType
  /** The page it is opened on: the new account page's way back (#324). */
  from?: AccountOrigin
}

/** The editor or the deletion screen (#297). */
type AccountEditorScreen = 'edit' | 'delete'

/**
 * Creates an account of any type, or renames / archives / deletes one. A bottom sheet
 * on phones, a side sheet otherwise. A new PEA, life insurance or employee
 * savings account can take its current value right away; a new account then
 * opens its page (crypto: to add the first holdings).
 */
export function AccountEditor({
  open,
  onOpenChange,
  account,
  defaultType = 'checking',
  from = 'accounts',
}: AccountEditorProps) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const id = useId()
  const creating = account === undefined
  const today = todayInParis()

  const [values, setValues] = useState<FormValues>({
    type: defaultType,
    follow: 'imports',
    name: '',
    institution: '',
    ...EMPTY_CRYPTO_SOURCE,
    value: '',
    date: today,
    contributions: '',
  })
  const [nameTouched, setNameTouched] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  /** The API refused the public key (checksum, already tracked…). */
  const [keyError, setKeyError] = useState<string>()
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [screen, setScreen] = useState<AccountEditorScreen>('edit')

  // Fresh form on every opening.
  useEffect(() => {
    if (!open) return
    setValues({
      type: account?.type ?? defaultType,
      follow: account?.balanceOnly ? 'balance' : 'imports',
      name: account?.name ?? optionOf(defaultType).defaultName,
      institution: account?.institution ?? '',
      ...EMPTY_CRYPTO_SOURCE,
      value: '',
      date: todayInParis(),
      contributions: '',
    })
    setNameTouched(false)
    setSubmitted(false)
    setKeyError(undefined)
    setScreen('edit')
  }, [open, account, defaultType])

  const set = (patch: Partial<FormValues>) =>
    setValues((current) => ({ ...current, ...patch }))
  const contributionsField = useSignedText(values.contributions, (text) =>
    set({ contributions: text }),
  )
  const balanceField = useSignedText(values.value, (text) =>
    set({ value: text }),
  )
  const followsBalance = takesFollow(values.type) && values.follow === 'balance'

  /** Changes what the name is proposed from, and the name if not typed. */
  const choose = (patch: Partial<FormValues>) => {
    if ('walletKeys' in patch || 'cryptoKind' in patch) setKeyError(undefined)
    setValues((current) => {
      const next = { ...current, ...patch }
      return nameTouched ? next : { ...next, name: suggestedName(next) }
    })
  }

  const errors = validate(values, today, creating)
  const valid = Object.keys(errors).length === 0
  const shown: FormErrors = submitted
    ? { ...errors, ...(keyError && { walletKeysError: keyError }) }
    : {}

  const create = useMutation({
    mutationFn: async () => {
      const created = await createAccount(
        picksCryptoProvider(values, true)
          ? {
              name: values.name.trim(),
              type: 'crypto',
              institution: cryptoProviderName(values) || null,
              ...cryptoSourceBody(values),
            }
          : {
              name: values.name.trim(),
              type: values.type,
              institution: values.institution.trim() || null,
              // « Solde seul » (#775): its first balance as of today.
              ...(followsBalance && {
                balanceOnly: true,
                ...(values.value.trim() !== '' && {
                  balanceCents: parseAmountToCents(values.value)!,
                }),
              }),
            },
      )
      let valueSaved = true
      if (startsWithValue(values.type) && values.value.trim() !== '') {
        try {
          await saveSnapshot(created.id, values.date, {
            valueCents: parseAmountToCents(values.value)!,
            contributionsCents:
              values.contributions.trim() === ''
                ? null
                : parseAmountToCents(values.contributions),
            note: null,
          })
        } catch {
          valueSaved = false
        }
      }
      if (startsWithBalance(values.type) && values.value.trim() !== '') {
        try {
          await saveSnapshot(created.id, previousDay(today), {
            valueCents: parseAmountToCents(values.value)!,
            contributionsCents: null,
            note: null,
          })
        } catch {
          valueSaved = false
        }
      }
      return { created, valueSaved }
    },
    onSuccess: async ({ created, valueSaved }) => {
      if (valueSaved) toast.success(`Compte « ${created.name} » créé`)
      else
        toast.warning(
          startsWithBalance(created.type)
            ? `Compte « ${created.name} » créé, mais son solde n’a pas pu être enregistré. Ajoutez-le depuis sa page.`
            : `Compte « ${created.name} » créé, mais sa valeur n’a pas pu être enregistrée. Ajoutez-la depuis sa page.`,
        )
      onOpenChange(false)
      await Promise.all([
        afterAccountsChanged(queryClient),
        afterSnapshotsChanged(queryClient),
      ])
      await navigate({
        to: ROUTES.account,
        params: { accountId: created.id },
        search: accountLinkSearch(from),
      })
    },
    onError: (error) => {
      const message = walletKeyErrorMessage(error)
      if (message) setKeyError(message)
      toast.error(message ?? accountErrorMessage(error))
    },
  })

  const rename = useMutation({
    mutationFn: () =>
      updateAccount(
        account!.id,
        // A crypto account's exchange or wallet is set when it is created.
        account!.type === 'crypto'
          ? { name: values.name.trim() }
          : {
              name: values.name.trim(),
              institution: values.institution.trim() || null,
              ...(takesFollow(account!.type) &&
                followsBalance !== account!.balanceOnly && {
                  balanceOnly: followsBalance,
                }),
            },
      ),
    onSuccess: async (saved) => {
      toast.success(`Compte « ${saved.name} » enregistré`)
      onOpenChange(false)
      await afterAccountsChanged(queryClient)
    },
    onError: (error) => toast.error(accountErrorMessage(error)),
  })

  const archive = useMutation({
    mutationFn: (archived: boolean) => updateAccount(account!.id, { archived }),
    onSuccess: async (saved) => {
      toast.success(
        saved.archivedAt
          ? `Compte « ${saved.name} » archivé`
          : `Compte « ${saved.name} » réactivé`,
      )
      setConfirmArchive(false)
      onOpenChange(false)
      await afterAccountsChanged(queryClient)
    },
    onError: (error) => toast.error(accountErrorMessage(error)),
  })

  /** Leaves the deleted account's page, then refreshes everything it fed. */
  async function afterDelete(deleted: AccountDto) {
    onOpenChange(false)
    await navigate({ to: ROUTES.accounts })
    queryClient.removeQueries({ queryKey: accountKeys.detail(deleted.id) })
    // Its transactions counted in every page (spending, budgets, coverage…).
    await queryClient.invalidateQueries()
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (!valid) return
    if (creating) create.mutate()
    else rename.mutate()
  }

  const option = optionOf(values.type)
  const archived = account?.archivedAt != null
  const deleting = !creating && screen === 'delete'
  const title = creating
    ? 'Nouveau compte'
    : deleting
      ? `Supprimer « ${account.name} » ?`
      : 'Modifier le compte'
  const description = creating
    ? 'Compte bancaire, livret, titres-restaurant, placement ou crypto.'
    : deleting
      ? 'Le compte et toutes ses données.'
      : account.type === 'crypto'
        ? 'Nom affiché dans l’application.'
        : 'Nom et établissement affichés dans l’application.'

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side={editorSide(isMobile)}
          className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
        >
          <SheetBar
            title={title}
            description={description}
            onBack={deleting ? () => setScreen('edit') : undefined}
            action={
              deleting ? undefined : (
                <SheetBarAction
                  type="submit"
                  form={`${id}-form`}
                  label={creating ? 'Créer le compte' : 'Enregistrer'}
                  loading={creating ? create.isPending : rename.isPending}
                />
              )
            }
          />
          {!creating && screen === 'delete' ? (
            <DeleteAccountScreen
              account={account}
              onBack={() => setScreen('edit')}
              onDeleted={() => afterDelete(account)}
            />
          ) : (
            <form
              id={`${id}-form`}
              noValidate
              onSubmit={submit}
              className={FORM_SHEET_FORM}
            >
              <FormSheetBody>
                {creating && (
                  <Field>
                    <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
                    <NativeSelect
                      id={`${id}-type`}
                      className="w-full"
                      value={values.type}
                      onChange={(event) =>
                        choose({ type: event.target.value as AccountType })
                      }
                    >
                      {ACCOUNT_TYPE_OPTIONS.map(({ type, label }) => (
                        <NativeSelectOption key={type} value={type}>
                          {label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <FieldDescription>{option.hint}</FieldDescription>
                  </Field>
                )}
                {picksCryptoProvider(values, creating) && (
                  <CryptoSourceFields
                    id={id}
                    values={values}
                    errors={shown}
                    onChange={choose}
                    withSource
                  />
                )}
                <Field data-invalid={shown.name !== undefined}>
                  <FieldLabel htmlFor={`${id}-name`}>Nom</FieldLabel>
                  <Input
                    id={`${id}-name`}
                    autoComplete="off"
                    maxLength={NAME_MAX}
                    value={values.name}
                    aria-invalid={shown.name !== undefined}
                    onChange={(event) => {
                      setNameTouched(true)
                      set({ name: event.target.value })
                    }}
                  />
                  {shown.name ? (
                    <FieldError>{shown.name}</FieldError>
                  ) : (
                    picksCryptoProvider(values, creating) && (
                      <FieldDescription>Ex. « Ledger perso ».</FieldDescription>
                    )
                  )}
                </Field>
                {values.type === 'crypto' ? (
                  // Set when the account is created (source, exchange or wallet);
                  // another one is another account.
                  !creating && <CryptoSourceInfo account={account} />
                ) : (
                  <Field data-invalid={shown.institution !== undefined}>
                    <FieldLabel htmlFor={`${id}-institution`}>
                      Établissement
                    </FieldLabel>
                    <Input
                      id={`${id}-institution`}
                      autoComplete="off"
                      maxLength={NAME_MAX}
                      placeholder={
                        values.type === 'meal_voucher'
                          ? 'Émetteur de la carte'
                          : 'Banque, assureur…'
                      }
                      value={values.institution}
                      aria-invalid={shown.institution !== undefined}
                      onChange={(event) =>
                        set({ institution: event.target.value })
                      }
                    />
                    {shown.institution && (
                      <FieldError>{shown.institution}</FieldError>
                    )}
                  </Field>
                )}
                {takesFollow(values.type) && (
                  <Field>
                    <FieldTitle id={`${id}-follow`}>Suivi</FieldTitle>
                    <ChoiceTiles
                      aria-labelledby={`${id}-follow`}
                      options={FOLLOW_OPTIONS}
                      value={values.follow}
                      onValueChange={(follow) => set({ follow })}
                    />
                  </Field>
                )}
                {creating && (
                  <StartingValueFields
                    id={id}
                    values={values}
                    shown={shown}
                    set={set}
                    today={today}
                    followsBalance={followsBalance}
                    balanceField={balanceField}
                    contributionsField={contributionsField}
                  />
                )}
                {!creating && (
                  <EndSection
                    id={id}
                    archived={archived}
                    restoring={archived && archive.isPending}
                    onArchive={() =>
                      archived ? archive.mutate(false) : setConfirmArchive(true)
                    }
                    onDelete={() => setScreen('delete')}
                  />
                )}
              </FormSheetBody>
            </form>
          )}
        </SheetContent>
      </Sheet>
      {account && !archived && (
        <ConfirmDialog
          open={confirmArchive}
          onOpenChange={setConfirmArchive}
          title={`Archiver « ${account.name} » ?`}
          description="Il disparaît des listes et des imports. Son historique est conservé et vous pourrez le réactiver depuis la page Comptes."
          confirmLabel="Archiver"
          variant="danger"
          loading={archive.isPending}
          onConfirm={() => archive.mutate(true)}
        />
      )}
    </>
  )
}

/** "Nouveau compte" button that opens the account editor. */
export function NewAccountButton({
  label = 'Nouveau compte',
  defaultType,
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
        from={from}
      />
    </>
  )
}
