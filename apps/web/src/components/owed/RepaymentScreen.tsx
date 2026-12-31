import {
  Button,
  CategoryIcon,
  cn,
  EmptyState,
  IconDisc,
  Skeleton,
} from '@capi/ui'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import {
  CalendarClockIcon,
  CheckIcon,
  HandshakeIcon,
  Undo2Icon,
  UnlinkIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { ContactAvatar } from './ContactAvatar'
import { shortCents } from './DebtArrows'
import { owedErrorMessage, repaymentOptionsQuery } from './queries'
import type { RepaymentChoices } from './repayment-choices'
import { useRepaymentForm } from './repayment-form'
import { RepaymentPerson } from './RepaymentPerson'
import { repaymentKeyText } from '@capi/shared/repayment-form'
import type { RepaymentDraft } from '@capi/shared/transaction-draft'

const BODY = 'space-y-3 px-4 pt-3 pb-4'

/** Title of the screen in the transaction editor. */
export function repaymentTitle(item: TransactionDto): string {
  // Money in: someone pays the owner back; money out: he pays someone
  // back (#398: one name per direction).
  return item.amountCents > 0 ? 'On me rembourse' : 'Je rembourse'
}

interface ScreenProps {
  /** The transaction as saved: its repayments, its category. */
  item: Pick<TransactionDto, 'repayments' | 'category'>
  draft: RepaymentDraft
  onChange: (draft: RepaymentDraft) => void
  onDone: () => void
}

/**
 * Links a transfer to what it repays (#359, #1261): money in repays what
 * people owe the owner, money out what he owes. A white card per person, the
 * one whose bank words match the label open on what is left to repay, the
 * suggestion ticked; beside the name what is owed goes down with each tick.
 * Their shared charges still to come (#1038) are lines like the others.
 * « Marquer 45 € remboursés » stays under what scrolls (« Lier » said nothing
 * to the owner, 2026-12-23).
 *
 * In the editor's draft (#435): it and « Retirer » change only what
 * « Enregistrer » will send.
 */
export function RepaymentScreen(
  props: ScreenProps & { item: Pick<TransactionDto, 'id'> },
) {
  const [contactId, setContactId] = useState<string | null>(null)
  const options = useQuery({
    ...repaymentOptionsQuery(props.item.id, contactId),
    // The cards stay in place while another person's lines load.
    placeholderData: keepPreviousData,
  })
  return <RepaymentChoice {...props} options={options} onPick={setContactId} />
}

/**
 * The same cards for any transfer: one saved, or a statement's line not
 * added yet (#1833), which lists what it can repay its own way.
 */
export function RepaymentChoice({
  options,
  ...props
}: ScreenProps & {
  options: Pick<
    UseQueryResult<RepaymentChoices>,
    'data' | 'isPending' | 'isError' | 'error'
  >
  onPick: (contactId: string) => void
}) {
  if (options.isPending) {
    return (
      <SheetScroll className={BODY}>
        <div className="space-y-3" aria-busy="true" aria-label="Chargement">
          <Skeleton className="rounded-card h-[72px] w-full" />
          <Skeleton className="rounded-card h-32 w-full" />
        </div>
      </SheetScroll>
    )
  }
  if (options.isError || !options.data) {
    return (
      <SheetScroll className={BODY}>
        <p className="text-destructive text-sm">
          {owedErrorMessage(options.error)}
        </p>
      </SheetScroll>
    )
  }
  return (
    <RepaymentFields
      // A new person starts from their own suggestion.
      key={options.data.contactId ?? 'nobody'}
      {...props}
      options={options.data}
    />
  )
}

function RepaymentFields({
  item,
  options,
  draft,
  onChange,
  onPick,
  onDone,
}: ScreenProps & {
  options: RepaymentChoices
  onPick: (contactId: string) => void
}) {
  const form = useRepaymentForm({ item, options, draft })
  const { contacts, direction } = options
  return (
    <>
      <SheetScroll className={BODY}>
        <LinkedNow
          item={item}
          options={options}
          draft={draft}
          onChange={onChange}
        />
        {contacts.length === 0 ? (
          <EmptyState
            icon={<HandshakeIcon />}
            title={
              direction === 'owed_to_me'
                ? 'Personne ne vous doit rien'
                : 'Vous ne devez rien'
            }
          />
        ) : (
          <ul className="space-y-3">
            {contacts.map((contact) => (
              <RepaymentPerson
                key={contact.id}
                contact={contact}
                direction={direction}
                form={contact.id === options.contactId ? form : null}
                onOpen={() => onPick(contact.id)}
              />
            ))}
          </ul>
        )}
      </SheetScroll>
      {contacts.length > 0 && (
        <FormSheetFooter>
          <Rest cents={form.rest} category={item.category} />
          <Button
            type="button"
            disabled={!form.ok}
            className={FORM_SHEET_KEY}
            onClick={() => {
              onChange(form.linked())
              onDone()
            }}
          >
            {!form.clears && <CheckIcon aria-hidden strokeWidth={2.6} />}
            <span aria-live="polite">{repaymentKeyText(form, shortCents)}</span>
          </Button>
        </FormSheetFooter>
      )}
    </>
  )
}

/** What of the transfer stays in its own category. */
function Rest({
  cents,
  category,
}: {
  cents: number
  category: TransactionDto['category']
}) {
  if (cents <= 0) return null
  return (
    <p className="text-muted-foreground flex min-w-0 items-center justify-center gap-1.5 pb-1 text-xs">
      {category && (
        <CategoryIcon icon={category.icon} color={category.color} size="sm" />
      )}
      <span className="shrink-0 font-semibold tabular-nums">
        {shortCents(cents)}
      </span>
      <span className="truncate">en {category?.name ?? 'sa catégorie'}</span>
    </p>
  )
}

const toggled = (ids: readonly string[], id: string) =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]

/** What the transfer repays or paid ahead (#1038) already, each to take off. */
function LinkedNow({
  item,
  options,
  draft,
  onChange,
}: Omit<ScreenProps, 'onDone'> & { options: RepaymentChoices }) {
  const { unlink, unlinkAdvances } = draft
  if (item.repayments.length === 0 && options.advances.length === 0) return null
  return (
    <ul className="card-surface rounded-card p-1.5" aria-label="Déjà remboursé">
      {item.repayments.map((repayment) => (
        <LinkedRow
          key={repayment.id}
          leading={
            <ContactAvatar
              name={repayment.contactName}
              className="size-[32px] text-[13px]"
            />
          }
          name={repayment.contactName}
          cents={repayment.amountCents}
          dropped={unlink.includes(repayment.id)}
          onToggle={() =>
            onChange({ ...draft, unlink: toggled(unlink, repayment.id) })
          }
        />
      ))}
      {options.advances.map((advance) => (
        <LinkedRow
          key={advance.id}
          leading={
            <IconDisc>
              <CalendarClockIcon />
            </IconDisc>
          }
          name={advance.name}
          cents={advance.amountCents}
          dropped={unlinkAdvances.includes(advance.id)}
          onToggle={() =>
            onChange({
              ...draft,
              unlinkAdvances: toggled(unlinkAdvances, advance.id),
            })
          }
        />
      ))}
    </ul>
  )
}

function LinkedRow({
  leading,
  name,
  cents,
  dropped,
  onToggle,
}: {
  leading: ReactNode
  name: string
  cents: number
  dropped: boolean
  onToggle: () => void
}) {
  const KeyIcon = dropped ? Undo2Icon : UnlinkIcon
  return (
    <li className="flex min-h-12 items-center gap-3 pl-2">
      {leading}
      <span
        className={cn(
          'flex min-w-0 flex-1 items-center gap-2 text-sm font-medium',
          dropped && 'text-muted-foreground line-through',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="font-semibold tabular-nums">{shortCents(cents)}</span>
      </span>
      <Button
        type="button"
        size="sm"
        ghost
        variant="secondary"
        className="shrink-0"
        aria-label={`${dropped ? 'Garder' : 'Retirer'} ${shortCents(cents)} · ${name}`}
        onClick={onToggle}
      >
        <KeyIcon aria-hidden />
        {dropped ? 'Garder' : 'Retirer'}
      </Button>
    </li>
  )
}
