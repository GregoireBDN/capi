import { FieldError, SETTING_GROUP_CLASS, SettingRow } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  CalendarClockIcon,
  HandCoinsIcon,
  HandshakeIcon,
  MailIcon,
  ReceiptTextIcon,
  SplitIcon,
} from 'lucide-react'
import type { ComponentProps } from 'react'
import type {
  CategoryDto,
  SaveTransactionEditDto,
  TransactionDto,
  UpdateManualTransactionDto,
} from '#/api/types.gen'
import {
  RepaymentScreen,
  repaymentTitle,
} from '#/components/owed/RepaymentScreen'
import { contactsQuery, owedSummaryQuery, ShareFields } from '#/components/owed'
import type { Sharing } from '@capi/shared/category-sharing'
import { withShare } from '@capi/shared/edit-sharing'
import { FuelFillRows } from '#/components/fuel'
import { EnvelopeScreen } from '#/components/envelopes/EnvelopeScreen'
import { envelopesQuery } from '#/components/envelopes/queries'
import { SheetScroll } from '#/components/sheets'
import { followLabel, periodLabel } from '@capi/shared/subscription-follow'
import { formatCents } from '@capi/shared/money'
import { useModuleParts, useModuleQuery } from '#/lib/modules'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import type { TransactionChanges } from './changes'
import { counterpartLabel } from '@capi/shared/transaction-labels'
import { SplitDetour } from './SplitDetour'
import { FollowDetour } from './FollowDetour'
import { CounterpartScreen } from './CounterpartScreen'
import type { EditDraft } from '@capi/shared/transaction-draft'
import { draftSplitError } from '@capi/shared/transaction-split'

/**
 * What only exists once a transaction is there (#398): the settings the
 * « Options » step of an edit adds, each opening its own screen in the
 * editor's frame (‹ back to « Options »). Each changes the editor's draft
 * only, saved with everything else by « Enregistrer » (#435).
 */
export type EditDetour =
  | 'counterpart'
  | 'share'
  | 'repayment'
  | 'split'
  | 'prepaid'
  | 'envelope'

/**
 * What a transaction's row applies (`useTransactionActions`): one change at
 * once (the category picked in the row, « Classer », « Valider »), the amount
 * typed in the row, and the editor's « Enregistrer » (#435), each with its
 * toast « Annuler ».
 */
export interface TransactionEditActions {
  onChange: (changes: TransactionChanges) => void
  onUpdateManual: (changes: UpdateManualTransactionDto) => Promise<boolean>
  /** Saves every change of the editor at once; false when refused. */
  onSave: (edit: SaveTransactionEditDto) => Promise<boolean>
}

export function detourTitle(
  detour: EditDetour,
  item: TransactionDto,
  sharing: Sharing,
): string {
  switch (detour) {
    case 'counterpart':
      return counterpartLabel(item)
    case 'share':
      return shareLabel(item, sharing.usual !== null)
    case 'repayment':
      return repaymentTitle(item)
    case 'split':
      return 'Répartir'
    case 'prepaid':
      return 'Abonnement'
    case 'envelope':
      return 'Enveloppe'
  }
}

/**
 * « J’ai payé pour quelqu’un » on money out, « Partager ce revenu » in;
 * « Partager autrement » where its category shares it already (#1879).
 */
function shareLabel(item: TransactionDto, usual = false): string {
  if (usual) return 'Partager autrement'
  return item.amountCents < 0
    ? 'J’ai payé pour quelqu’un'
    : 'Partager ce revenu'
}

/** An edit's own options in their white card, no title (#1246). */
export function EditRows({
  shareError,
  ...rows
}: ComponentProps<typeof EditOptionRows> & { shareError: boolean }) {
  return (
    <div className="space-y-2">
      <EditOptionRows {...rows} />
      {shareError && <FieldError>Les parts dépassent la dépense.</FieldError>}
    </div>
  )
}

/** Who shares it, by hand: hidden on one « Juste pour moi » (#1879). */
function ShareRow({
  item,
  sharing: { usual, share, by },
  onClick,
}: {
  item: TransactionDto
  sharing: Sharing
  onClick: () => void
}) {
  if (usual && by === 'mine') return null
  const names = share.people.map((person) => person.name).join(', ')
  return (
    <SettingRow
      icon={HandCoinsIcon}
      color="var(--chart-2)"
      label={shareLabel(item, usual !== null)}
      // No « Non »: beside the long label it would be cut (#409). Its card
      // above says who, when its category shares it.
      value={usual ? undefined : names || undefined}
      onClick={onClick}
    />
  )
}

/** The rows of an edit's « Options » that open a detour. */
function EditOptionRows({
  item,
  saved,
  draft,
  sharing,
  onOpen,
  onLeave,
}: {
  /** The transaction as the draft has it (kind, amount, account). */
  item: TransactionDto
  /** The transaction as saved: its repayments and debts. */
  saved: TransactionDto
  draft: EditDraft
  /** Who shares it now, whoever decided (#1879). */
  sharing: Sharing
  onOpen: (detour: EditDetour) => void
  /** Leaves the editor for another page (asks first when unsaved). */
  onLeave: (go: () => void) => void
}) {
  const navigate = useNavigate()
  const owed = useModuleQuery('shared-expenses', owedSummaryQuery)
  const accounts = useQuery(accountsQuery)
  const iOweCents = owed.data?.iOwe.totalCents ?? 0
  const owedToMeCents = owed.data?.owedToMe.totalCents ?? 0
  const split = draft.splits.length > 0
  const onAccount = item.accountId !== null
  const out = item.amountCents < 0
  // Money owed (#359): who owes what on it, what it repays.
  // What he owes on an expense paid for him (not on an income he shares, #950).
  const debt = onAccount
    ? undefined
    : saved.shares.find((s) => s.direction === 'i_owe')
  // An expense he paid, or an income partly someone else's (#950).
  const shareable =
    onAccount &&
    !split &&
    ((item.kind === 'expense' && out) || (item.kind === 'income' && !out))
  const repaidNames = [
    ...new Set([
      ...saved.repayments
        .filter((r) => !draft.repayment.unlink.includes(r.id))
        .map((r) => r.contactName),
      ...(draft.repayment.link?.items ?? []).map((i) => i.contactName),
    ]),
  ]
    .filter(Boolean)
    .join(', ')
  const linkedSomething =
    saved.repayments.length > 0 || draft.repayment.link !== null
  const counterpartName =
    draft.counterpartAccountId === null
      ? null
      : ((accounts.data ?? []).find((a) => a.id === draft.counterpartAccountId)
          ?.name ??
        (draft.counterpartAccountId === saved.counterpartAccountId
          ? saved.counterpartAccountName
          : null))
  const envelopes = useModuleQuery('envelopes', envelopesQuery())
  // An expense the owner paid, or a transfer out to another account of his
  // (#430): an envelope can pay it or follow its money.
  const envelopeable =
    onAccount &&
    out &&
    (item.kind === 'expense' ||
      (item.kind === 'transfer' && draft.counterpartAccountId !== null))
  const envelopeName = draft.envelope
    ? ((envelopes.data ?? []).find((e) => e.id === draft.envelope?.envelopeId)
        ?.name ?? '…')
    : null
  const categories = useQuery(categoriesQuery)
  const categoryNames = new Map(
    (categories.data ?? []).map((category) => [category.id, category.name]),
  )

  const rows = [
    item.kind === 'transfer' && (
      <SettingRow
        key="counterpart"
        icon={ArrowRightIcon}
        label={counterpartLabel(item)}
        value={counterpartName ?? 'Choisir'}
        onClick={() => onOpen('counterpart')}
      />
    ),
    shareable && (
      <ShareRow
        key="share"
        item={item}
        sharing={sharing}
        onClick={() => onOpen('share')}
      />
    ),
    <FuelFillRows key="fuelFill" item={item} />,
    debt && (
      <SettingRow
        key="debt"
        icon={ReceiptTextIcon}
        color="var(--chart-2)"
        label={`Je dois à ${debt.contactName}`}
        value={
          debt.state === 'repaid'
            ? 'Remboursé'
            : debt.state === 'forgiven'
              ? 'Abandonné'
              : formatCents(
                  debt.amountCents - debt.repaidCents - debt.forgivenCents,
                )
        }
        onClick={() =>
          onLeave(
            () =>
              void navigate({
                to: ROUTES.owedContact,
                params: { contactId: debt.contactId },
              }),
          )
        }
      />
    ),
    // A repayment, named by its direction (#398), only when there is
    // something to repay that way.
    onAccount && !out && (linkedSomething || owedToMeCents > 0) && (
      <SettingRow
        key="repaid"
        icon={HandshakeIcon}
        label="On me rembourse"
        value={repaidNames || 'Non'}
        onClick={() => onOpen('repayment')}
      />
    ),
    onAccount && out && (linkedSomething || iOweCents > 0) && (
      <SettingRow
        key="repay"
        icon={HandshakeIcon}
        label="Je rembourse"
        value={repaidNames || 'Non'}
        onClick={() => onOpen('repayment')}
      />
    ),
    <SettingRow
      key="split"
      icon={SplitIcon}
      label={split ? 'Répartition' : 'Répartir'}
      value={
        // Started but not adding up yet: ✓ is refused until it does.
        split &&
        draftSplitError(draft.splits, item.amountCents, categories.data ?? [])
          ? 'À compléter'
          : split
            ? [
                ...new Set(
                  draft.splits.map(
                    (part) => categoryNames.get(part.categoryId) ?? '…',
                  ),
                ),
              ].join(', ')
            : 'Non'
      }
      onClick={() => onOpen('split')}
    />,
    item.kind === 'expense' && out && (
      <SettingRow
        key="prepaid"
        icon={CalendarClockIcon}
        // How often it is paid (#784); short values, so they
        // stay whole beside the label on a phone.
        label="Abonnement"
        value={
          // Not followed: the term #439 suggests, until one is chosen.
          !draft.prepaidTermMonths &&
          !draft.recurringCadence &&
          !saved.prepaidItemId &&
          saved.prepaidSuggestion
            ? `${periodLabel(saved.prepaidSuggestion.termMonths)} ?`
            : followLabel({
                cadence: draft.recurringCadence,
                termMonths: draft.prepaidTermMonths,
              })
        }
        onClick={() => onOpen('prepaid')}
      />
    ),
    envelopeable && ((envelopes.data ?? []).length > 0 || draft.envelope) && (
      <SettingRow
        key="envelope"
        icon={MailIcon}
        label="Enveloppe"
        value={envelopeName ?? 'Non'}
        onClick={() => onOpen('envelope')}
      />
    ),
  ].filter(Boolean)

  return <div className={SETTING_GROUP_CLASS}>{useModuleParts(rows)}</div>
}

/**
 * One detour's screen under the editor's bar: it changes the draft (#435),
 * nothing is saved before « Enregistrer ». A repayment (#1261) and a
 * subscription (#1263) lay themselves out, their key staying under what
 * scrolls; the others scroll whole.
 */
export function EditDetourScreen(props: EditDetourProps) {
  if (props.detour === 'repayment') {
    const { saved, draft, onDraftChange, onDone } = props
    return (
      <RepaymentScreen
        item={saved}
        draft={draft.repayment}
        onChange={(repayment) => onDraftChange({ ...draft, repayment })}
        onDone={onDone}
      />
    )
  }
  if (props.detour === 'prepaid') return <FollowDetour {...props} />
  return (
    <SheetScroll className="px-4 pt-3 pb-6">
      <DetourFields {...props} detour={props.detour} />
    </SheetScroll>
  )
}

interface EditDetourProps {
  detour: EditDetour
  /** The transaction as the draft has it (kind, amount, day). */
  item: TransactionDto
  /** The transaction as saved: what is linked to it now. */
  saved: TransactionDto
  categories: readonly CategoryDto[]
  draft: EditDraft
  /** Who shares it now, whoever decided (#1879). */
  sharing: Sharing
  /** The draft as the editor opened: what « Réinitialiser » puts back. */
  initial: EditDraft
  /** ✓ was tried: say what is wrong. */
  showErrors: boolean
  onDraftChange: (draft: EditDraft) => void
  /** Back to « Options ». */
  onDone: () => void
}

function DetourFields({
  detour,
  item,
  saved,
  categories,
  draft,
  sharing,
  initial,
  showErrors,
  onDraftChange,
  onDone,
}: EditDetourProps & { detour: Exclude<EditDetour, 'repayment' | 'prepaid'> }) {
  const contacts = useQuery({ ...contactsQuery(), enabled: detour === 'share' })
  switch (detour) {
    case 'counterpart':
      return (
        <CounterpartScreen
          item={item}
          value={draft.counterpartAccountId}
          onPick={(counterpartAccountId) => {
            onDraftChange({ ...draft, counterpartAccountId })
            onDone()
          }}
        />
      )
    case 'share':
      if (draft.splits.length > 0) {
        return (
          <p className="text-muted-foreground text-sm">
            Cette opération est répartie entre plusieurs catégories : retirez la
            répartition pour la partager.
          </p>
        )
      }
      return (
        <ShareFields
          totalCents={Math.abs(item.amountCents)}
          draft={sharing.share}
          onChange={(share) =>
            onDraftChange(
              withShare(draft, share, { usual: sharing.usual, saved }),
            )
          }
          contacts={contacts.data ?? []}
        />
      )
    case 'envelope':
      return (
        <EnvelopeScreen
          item={item}
          value={draft.envelope}
          onChange={(envelope) => onDraftChange({ ...draft, envelope })}
          onDone={onDone}
        />
      )
    case 'split':
      return (
        <SplitDetour
          item={item}
          categories={categories}
          draft={draft}
          initial={initial}
          showErrors={showErrors}
          onDraftChange={onDraftChange}
        />
      )
  }
}
