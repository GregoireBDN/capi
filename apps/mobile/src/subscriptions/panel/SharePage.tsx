import { useQuery } from '@tanstack/react-query'
import { Check, UserMinus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { personRef } from '@capi/shared/shares'
import type { Person } from '@capi/shared/shares'
import { PeoplePicker } from '#/add/PeoplePicker'
import { contactsQuery } from '#/add/queries'
import type { RecurringItemDto, SetRecurringShareDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { AmountBox } from '#/operations/AmountBox'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { T } from '#/ui/T'

type How = 'half' | 'amount'

/**
 * « Partager » (#359, #950): a person, and half or a fixed amount of each
 * charge of a confirmed item. Charges booked from this month on get their
 * share; changing it changes later charges only. Saved by its own key, at
 * once: a share is not part of the editor's draft.
 */
export function SharePage({
  item,
  today,
  busy,
  onBack,
  onSave,
  onClear,
}: {
  item: RecurringItemDto
  today: string
  /** Which key turns. */
  busy: 'share' | 'unshare' | null
  onBack: () => void
  onSave: (body: SetRecurringShareDto) => void
  onClear: () => void
}) {
  const theme = useTheme()
  const contacts = useQuery(contactsQuery)
  const { share } = item
  const [person, setPerson] = useState<Person | null>(
    share ? { contactId: share.contactId, name: share.contactName } : null,
  )
  const [how, setHow] = useState<How>(
    share?.amountCents != null ? 'amount' : 'half',
  )
  const [amount, setAmount] = useState(
    share?.amountCents != null ? centsToInput(share.amountCents) : '',
  )
  const amountCents = parseEurosToCents(amount) ?? 0
  const each = item.direction === 'credit' ? 'versement' : 'prélèvement'
  const ready = person !== null && (how === 'half' || amountCents > 0)
  return (
    <DetailPage
      title={share ? 'Partage' : 'Partager'}
      back={`Retour à ${item.name}`}
      onBack={onBack}
    >
      <PeoplePicker
        label="Avec qui ?"
        contacts={(contacts.data ?? []).filter(({ archivedAt }) => !archivedAt)}
        chosen={person ? [person] : []}
        onPick={setPerson}
      />
      <ChoiceTiles<How>
        value={how}
        onChange={setHow}
        options={[
          { value: 'half', label: 'Moitié' },
          { value: 'amount', label: 'Montant' },
        ]}
      />
      {how === 'amount' && (
        <Card
          style={{
            minHeight: 60,
            paddingHorizontal: 14,
            gap: 10,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <T size={17} style={{ flex: 1 }}>
            Sa part de chaque {each}
          </T>
          <AmountBox
            label={`Sa part de chaque ${each}`}
            value={amount}
            placeholder="0,00"
            onChange={setAmount}
          />
        </Card>
      )}
      <T size={15.5} color={theme.muted}>
        {share
          ? 'Un changement vaut pour les prochains seulement.'
          : `Chaque ${each} de ce mois et des suivants est partagé.`}
      </T>
      <View style={{ gap: 8 }}>
        <Button
          icon={Check}
          label="Enregistrer le partage"
          busy={busy === 'share'}
          disabled={!ready || busy !== null}
          onPress={() => {
            if (!person) return
            onSave({
              ...personRef(person),
              ...(how === 'half' ? { bps: 5_000 } : { amountCents }),
              // A share changed keeps its start; a new one starts this month.
              from: share?.from ?? `${today.slice(0, 7)}-01`,
            })
          }}
        />
        {share && (
          <Button
            kind="quiet"
            icon={UserMinus}
            label="Ne plus partager"
            busy={busy === 'unshare'}
            disabled={busy !== null}
            onPress={onClear}
          />
        )}
      </View>
    </DetailPage>
  )
}
