import {
  firstTicks,
  linkedDraft,
  repaymentKeyText,
  repaymentLines,
  repaymentRoom,
  repaymentState,
  toggledTicks,
} from '@capi/shared/repayment-form'
import type { RepaymentDraft } from '@capi/shared/transaction-draft'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import { CalendarClock, Check, Handshake } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type {
  ReceivableDto,
  RepaymentOptionsDto,
  TransactionDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { shortCents } from '#/owed/format'
import { PersonDisc } from '#/owed/PersonDisc'
import { repaymentOptionsQuery } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { RepaymentPerson } from './RepaymentPerson'

/** The page's name, by the way the money goes (#398). */
export const repaymentTitle = (item: { amountCents: number }) =>
  item.amountCents > 0 ? 'On me rembourse' : 'Je rembourse'

/** What the cards read of a transfer's options, saved or not added yet. */
type Options = Pick<
  RepaymentOptionsDto,
  | 'direction'
  | 'splitId'
  | 'availableCents'
  | 'contacts'
  | 'contactId'
  | 'suggestion'
  | 'expected'
  | 'advances'
> & {
  items: Pick<
    ReceivableDto,
    'id' | 'label' | 'bookingDate' | 'leftCents' | 'category'
  >[]
}

interface PageProps {
  /** The operation as saved: its repayments, its category. */
  item: Pick<TransactionDto, 'amountCents' | 'repayments' | 'category'>
  draft: RepaymentDraft
  onChange: (draft: RepaymentDraft) => void
  onBack: () => void
}

/**
 * What a transfer repays (#359, #1261), a page of the operation's panel:
 * money in repays what people owe the owner, money out what he owes. A card
 * per person, the one whose bank words match the label open on their lines,
 * the suggestion ticked; beside the name what is owed goes down with each
 * tick. The key and « Retirer » change the editor's draft only: nothing is
 * saved before « Enregistrer » (#435).
 */
export function RepaymentPage(
  props: PageProps & { item: Pick<TransactionDto, 'id'> },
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
  onPick,
  ...props
}: PageProps & {
  options: Pick<
    UseQueryResult<Options>,
    'data' | 'isError' | 'error' | 'isFetching' | 'refetch'
  >
  onPick: (contactId: string) => void
}) {
  return (
    <DetailPage title={repaymentTitle(props.item)} onBack={props.onBack}>
      {options.data ? (
        <Fields
          // A new person starts from their own suggestion.
          key={options.data.contactId ?? 'nobody'}
          {...props}
          options={options.data}
          onPick={onPick}
        />
      ) : (
        options.isError && (
          <LoadError
            error={options.error}
            busy={options.isFetching}
            onRetry={() => void options.refetch()}
          />
        )
      )}
    </DetailPage>
  )
}

function Fields({
  item,
  options,
  draft,
  onChange,
  onPick,
  onBack,
}: PageProps & {
  options: Options
  onPick: (contactId: string) => void
}) {
  const repayment = { item, options, draft }
  const lines = repaymentLines(repayment)
  const [ticks, setTicks] = useState(() =>
    firstTicks(repayment, lines, repaymentRoom(repayment, lines)),
  )
  const state = repaymentState(repayment, lines, ticks)
  const { contacts, direction } = options
  return (
    <>
      <LinkedNow
        item={item}
        options={options}
        draft={draft}
        onChange={onChange}
      />
      {contacts.length === 0 && (
        <EmptyState
          icon={Handshake}
          title={
            direction === 'owed_to_me'
              ? 'Personne ne vous doit rien'
              : 'Vous ne devez rien'
          }
        />
      )}
      {contacts.map((contact) => {
        const open = contact.id === options.contactId
        return (
          <RepaymentPerson
            key={contact.id}
            contact={contact}
            direction={direction}
            lines={open ? lines : null}
            ticks={ticks}
            paidCents={open ? state.openCents : 0}
            onOpen={() => onPick(contact.id)}
            onToggle={(key) => setTicks((now) => toggledTicks(now, key))}
            onType={(key, text) =>
              setTicks(({ checked, texts }) => ({
                checked,
                texts: { ...texts, [key]: text },
              }))
            }
          />
        )
      })}
      {contacts.length > 0 && (
        <View style={{ gap: 8 }}>
          <Rest cents={state.rest} category={item.category} />
          <Button
            icon={state.clears ? undefined : Check}
            label={repaymentKeyText(state, shortCents)}
            disabled={!state.ok}
            onPress={() => {
              haptic.key()
              onChange(linkedDraft(repayment, lines, ticks))
              onBack()
            }}
          />
        </View>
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
  const theme = useTheme()
  if (cents <= 0) return null
  return (
    <T size={15.5} color={theme.muted} style={{ textAlign: 'center' }}>
      {`${shortCents(cents)} en ${category?.name ?? 'sa catégorie'}`}
    </T>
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
}: Pick<PageProps, 'item' | 'draft' | 'onChange'> & {
  options: Options
}) {
  const theme = useTheme()
  const { unlink, unlinkAdvances } = draft
  if (item.repayments.length === 0 && options.advances.length === 0) return null
  return (
    <Card style={{ paddingVertical: 6, paddingLeft: 14, paddingRight: 6 }}>
      {item.repayments.map((repayment) => (
        <LinkedRow
          key={repayment.id}
          leading={<PersonDisc name={repayment.contactName} size={32} />}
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
          leading={<Disc size={32} icon={CalendarClock} color={theme.chart5} />}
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
    </Card>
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
  const theme = useTheme()
  const ink = dropped ? theme.muted : theme.foreground
  const struck = dropped
    ? ({ textDecorationLine: 'line-through' } as const)
    : undefined
  return (
    <View
      style={{
        minHeight: 52,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View
        accessible
        accessibilityLabel={`${name}, ${shortCents(cents)}${dropped ? ', retiré' : ''}`}
        style={{ flex: 1, gap: 10, flexDirection: 'row', alignItems: 'center' }}
      >
        {leading}
        <T
          size={17}
          color={ink}
          numberOfLines={1}
          style={{ flex: 1, ...struck }}
        >
          {name}
        </T>
        <T
          size={17}
          tabular
          color={ink}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={struck}
        >
          {shortCents(cents)}
        </T>
      </View>
      <TextLink label={dropped ? 'Garder' : 'Retirer'} onPress={onToggle} />
    </View>
  )
}
