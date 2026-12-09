import {
  cn,
  DateField,
  Dialog,
  DialogContent,
  Input,
  NativeSelect,
  NativeSelectOption,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarIcon,
  GiftIcon,
  LandmarkIcon,
  TagIcon,
  UsersIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { toast } from 'sonner'
import type { CategoryDto, ContactDto, RecurringItemDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import { centsToInput, parseEurosToCents } from '#/components/budget/amount'
import { CategoryField } from '#/components/categories/CategoryPicker'
import {
  afterOwedChanged,
  contactsQuery,
  setRecurringShare,
} from '#/components/owed/queries'
import { accountsQuery } from '#/lib/queries'
import { formatCents } from '#/lib/money'
import { addDays, formatDayMonth } from './format'
import {
  afterPrepaidChanged,
  changeRecurringPlan,
  createRecurringItem,
  recurringErrorMessage,
} from './queries'
import { ChargesStrip, planCharges } from './ChargesStrip'
import type { PlanCadence } from './ChargesStrip'

const NAME_MAX = 255
/** A first charge may be up to this many days back (its charge is still made). */
const CATCH_UP_DAYS = 7

type ShareHow = 'half' | 'amount'

/**
 * « Nouvel abonnement » (#914, the owner's « C · Les prochains
 * prélèvements »): a subscription added by hand before its first charge.
 * Its name and price on top, then its next three charges as bars (the
 * credit left dashed, the contact's part green), the cadence, and one row
 * per setting: first charge, account, category, credit left, share. With
 * `item`, the same sheet is « Changer d'offre »: a new price, cadence and
 * first charge for that subscription, with the old plan's credit. A
 * bottom sheet on phones, a dialog elsewhere.
 */
export function AddSubscriptionSheet({
  open,
  onOpenChange,
  today,
  categories,
  item = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  today: string
  categories: readonly CategoryDto[]
  /** Changing this subscription's plan; null adds one. */
  item?: RecurringItemDto | null
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const changing = item !== null
  const accounts = useQuery({ ...accountsQuery, enabled: open && !changing })
  const contacts = useQuery({ ...contactsQuery(), enabled: open && !changing })

  const bankAccounts = (accounts.data ?? []).filter(
    (account) =>
      (account.type === 'checking' || account.type === 'savings') &&
      !account.balanceOnly &&
      account.archivedAt === null,
  )
  const subscriptionsId =
    categories.find((category) => category.slug === 'subscriptions')?.id ?? ''

  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [cadence, setCadence] = useState<PlanCadence>('monthly')
  const [startsOn, setStartsOn] = useState(today)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [credit, setCredit] = useState('')
  const [contactId, setContactId] = useState('')
  const [shareHow, setShareHow] = useState<ShareHow>('amount')
  const [shareAmount, setShareAmount] = useState('')

  // Fresh on every opening; « Changer d'offre » starts from the item.
  useEffect(() => {
    if (!open) return
    setName(item?.name ?? '')
    setAmount(item ? centsToInput(item.typicalAmountCents) : '')
    setCadence(item?.cadence === 'weekly' ? 'weekly' : 'monthly')
    setStartsOn(
      item?.nextExpectedDate && item.nextExpectedDate >= today
        ? item.nextExpectedDate
        : today,
    )
    setAccountId('')
    setCategoryId('')
    setCredit(item?.creditCents ? centsToInput(item.creditCents) : '')
    setContactId('')
    setShareHow('amount')
    setShareAmount('')
  }, [open, item, today])
  // The first bank account and « Abonnements » once they are known.
  useEffect(() => {
    if (open && !changing && accountId === '' && bankAccounts[0]) {
      setAccountId(bankAccounts[0].id)
    }
  }, [open, changing, accountId, bankAccounts])
  useEffect(() => {
    if (open && !changing && categoryId === '' && subscriptionsId) {
      setCategoryId(subscriptionsId)
    }
  }, [open, changing, categoryId, subscriptionsId])

  const amountCents = parseEurosToCents(amount) ?? 0
  const creditCents = parseEurosToCents(credit) ?? 0
  const share = changing
    ? item.share
      ? { bps: item.share.bps, amountCents: item.share.amountCents }
      : null
    : contactId
      ? shareHow === 'half'
        ? { bps: 5_000, amountCents: null }
        : { bps: null, amountCents: parseEurosToCents(shareAmount) ?? 0 }
      : null
  const charges = planCharges({
    amountCents,
    creditCents,
    cadence,
    startsOn: startsOn || today,
    share,
  })

  const nameError = name.trim() === ''
  const amountError = amountCents <= 0
  const shareError =
    !changing && contactId !== '' && shareHow === 'amount'
      ? (share?.amountCents ?? 0) <= 0 ||
        (share?.amountCents ?? 0) > amountCents
      : false
  const invalid =
    nameError ||
    amountError ||
    shareError ||
    !startsOn ||
    (!changing && accountId === '')

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        amountCents,
        cadence,
        startsOn,
        creditCents: creditCents > 0 ? creditCents : null,
      }
      if (changing) {
        return changeRecurringPlan(item.id, {
          ...body,
          ...(name.trim() !== item.name ? { name: name.trim() } : {}),
        })
      }
      const created = await createRecurringItem({
        ...body,
        name: name.trim(),
        accountId,
        categoryId: categoryId || null,
      })
      if (contactId && share) {
        try {
          await setRecurringShare(created.id, {
            contactId,
            ...(share.bps !== null
              ? { bps: share.bps }
              : { amountCents: share.amountCents! }),
            from: startsOn,
          })
        } catch {
          // Added all the same: the share is set again from its editor.
          toast.error(`${created.name} ajouté, mais pas son partage.`)
        }
      }
      return created
    },
    onSuccess: async (saved) => {
      onOpenChange(false)
      await Promise.all([
        afterPrepaidChanged(queryClient),
        afterOwedChanged(queryClient),
      ])
      toast.success(
        changing
          ? `${saved.name} : nouvelle offre le ${formatDayMonth(startsOn, today)}`
          : `${saved.name} ajouté`,
      )
    },
    onError: (error) => toast.error(addErrorMessage(error, changing)),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!invalid) save.mutate()
  }

  const initial = (name.trim().charAt(0) || '?').toUpperCase()

  const content = (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <SheetBar
        title={changing ? 'Changer d’offre' : 'Nouvel abonnement'}
        action={
          <SheetBarAction
            type="submit"
            label={changing ? 'Valider' : 'Ajouter'}
            loading={save.isPending}
            disabled={invalid}
          />
        }
      />
      <div
        data-sheet-scroll=""
        className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-4 pb-8"
      >
        <div className="flex flex-col items-center gap-2 pt-2">
          {changing ? (
            <span className="text-muted-foreground text-sm tabular-nums line-through">
              {formatCents(item.typicalAmountCents)}
            </span>
          ) : (
            <span
              aria-hidden
              className="bg-chart-7 grid size-14 place-items-center rounded-full text-2xl font-semibold text-white"
            >
              {initial}
            </span>
          )}
          <Input
            ref={nameRef}
            aria-label="Nom"
            placeholder="Nom"
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            aria-invalid={nameError}
            onChange={(event) => setName(event.target.value)}
            className="max-w-60 text-center text-lg font-semibold"
          />
          <AmountField
            aria-label="Prix de chaque prélèvement"
            placeholder="0,00"
            groupClassName="w-[10rem]"
            className="text-center text-3xl font-semibold md:text-3xl"
            value={amount}
            onValueChange={setAmount}
            aria-invalid={amount !== '' && amountError}
          />
        </div>

        {amountCents > 0 && <ChargesStrip charges={charges} today={today} />}

        <SegmentedControl
          aria-label="Rythme"
          value={cadence}
          onValueChange={setCadence}
          fullWidth
        >
          <SegmentedControlItem value="monthly">
            Chaque mois
          </SegmentedControlItem>
          <SegmentedControlItem value="weekly">
            Chaque semaine
          </SegmentedControlItem>
        </SegmentedControl>

        <div className="space-y-2">
          <Row
            icon={<CalendarIcon />}
            label="1er prélèvement"
            htmlFor={`${id}-start`}
            tint="bg-chart-1"
          >
            <DateField
              id={`${id}-start`}
              value={startsOn}
              onChange={setStartsOn}
              min={addDays(today, -CATCH_UP_DAYS)}
              max={addDays(today, 366)}
              today={today}
              title="1er prélèvement"
            />
          </Row>
          {!changing && (
            <>
              <Row
                icon={<LandmarkIcon />}
                label="Compte"
                htmlFor={`${id}-account`}
                tint="bg-chart-1"
              >
                <NativeSelect
                  id={`${id}-account`}
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                >
                  {bankAccounts.map((account) => (
                    <NativeSelectOption key={account.id} value={account.id}>
                      {account.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Row>
              <Row
                icon={<TagIcon />}
                label="Catégorie"
                htmlFor={`${id}-category`}
                tint="bg-chart-1"
              >
                <CategoryField
                  id={`${id}-category`}
                  label="Catégorie"
                  categories={categories}
                  kinds={['expense']}
                  value={categoryId || null}
                  onPick={setCategoryId}
                  none={{
                    label: 'Sans catégorie',
                    selected: categoryId === '',
                    onPick: () => setCategoryId(''),
                  }}
                />
              </Row>
            </>
          )}
          <Row
            icon={<GiftIcon />}
            label="Crédit restant"
            htmlFor={`${id}-credit`}
            tint="bg-chart-6"
          >
            <AmountField
              id={`${id}-credit`}
              placeholder="0,00"
              className="text-right"
              value={credit}
              onValueChange={setCredit}
            />
          </Row>
          {!changing && (
            <ShareRows
              id={id}
              contacts={contacts.data ?? []}
              contactId={contactId}
              onContact={setContactId}
              how={shareHow}
              onHow={setShareHow}
              amount={shareAmount}
              onAmount={setShareAmount}
              invalid={shareError}
            />
          )}
        </div>
      </div>
    </form>
  )

  return isMobile ? (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="screen">{content}</SheetContent>
    </Sheet>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(46rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          nameRef.current?.focus()
        }}
      >
        {content}
      </DialogContent>
    </Dialog>
  )
}

/**
 * One setting: a tinted disc, then its few words above its control (on the
 * phone a label sits above its value, the controls get the row's width).
 */
function Row({
  icon,
  label,
  htmlFor,
  tint,
  children,
}: {
  icon: ReactNode
  label: string
  htmlFor: string
  tint: string
  children: ReactNode
}) {
  return (
    <div className="glass-card flex items-center gap-3 rounded-xl px-3 py-2">
      <span
        aria-hidden
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full text-white [&_svg]:size-4',
          tint,
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <label
          htmlFor={htmlFor}
          className="text-muted-foreground block truncate text-sm"
        >
          {label}
        </label>
        <div className="min-w-0 [&>*]:w-full">{children}</div>
      </div>
    </div>
  )
}

/** « Partager » : a contact, then half or a fixed amount of each charge. */
function ShareRows({
  id,
  contacts,
  contactId,
  onContact,
  how,
  onHow,
  amount,
  onAmount,
  invalid,
}: {
  id: string
  contacts: readonly ContactDto[]
  contactId: string
  onContact: (id: string) => void
  how: ShareHow
  onHow: (how: ShareHow) => void
  amount: string
  onAmount: (amount: string) => void
  invalid: boolean
}) {
  const open = contacts.filter((contact) => !contact.archivedAt)
  return (
    <>
      <Row
        icon={<UsersIcon />}
        label="Partager"
        htmlFor={`${id}-contact`}
        tint="bg-chart-6"
      >
        <NativeSelect
          id={`${id}-contact`}
          value={contactId}
          onChange={(event) => onContact(event.target.value)}
        >
          <NativeSelectOption value="">Personne</NativeSelectOption>
          {open.map((contact) => (
            <NativeSelectOption key={contact.id} value={contact.id}>
              {contact.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Row>
      {contactId && (
        <Row
          icon={<UsersIcon />}
          label="Sa part"
          htmlFor={`${id}-share`}
          tint="bg-chart-6"
        >
          <div className="space-y-2">
            <SegmentedControl
              aria-label="Comment"
              value={how}
              onValueChange={onHow}
              fullWidth
            >
              <SegmentedControlItem value="amount">
                Montant
              </SegmentedControlItem>
              <SegmentedControlItem value="half">Moitié</SegmentedControlItem>
            </SegmentedControl>
            {how === 'amount' && (
              <AmountField
                id={`${id}-share`}
                placeholder="0,00"
                aria-label="Sa part de chaque prélèvement"
                className="text-right"
                value={amount}
                onValueChange={onAmount}
                aria-invalid={invalid}
              />
            )}
          </div>
        </Row>
      )}
    </>
  )
}

function addErrorMessage(error: unknown, changing: boolean): string {
  const status = (error as { status?: number | null }).status
  if (status === 409 && !changing) {
    return 'Ce compte suit déjà cet abonnement : changez plutôt son offre.'
  }
  if (status === 400) return 'Vérifiez la date et les montants.'
  return recurringErrorMessage(error)
}
