import { formatCents } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { Link2, Mail, Send, UserPlus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ContactDto, RepaymentRequestStatusDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { PersonDisc } from '#/owed/PersonDisc'
import {
  acceptLink,
  askLink,
  askRepayment,
  everyContactQuery,
} from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import type { Act } from './act'
import { Hint, Refusal } from './Parts'
import { PanelPage } from '#/ui/PanelPage'

const EMAIL = /^\S+@\S+\.\S+$/

/**
 * « Sam a Capi ? » (#561): the email of the Capi user to link a contact to.
 * Nothing is shared before they accept; the answer never says whether the
 * email has an account.
 */
export function AskLinkPage({
  contact,
  act,
}: {
  contact: ContactDto
  act: Act
}) {
  const [email, setEmail] = useState('')
  const valid = EMAIL.test(email.trim())
  const send = () =>
    void act.act(
      () => askLink(contact.id, email.trim()),
      () => ({
        text: `Demande envoyée à ${contact.name}`,
      }),
    )
  return (
    <PanelPage title={`${contact.name} a Capi ?`}>
      <TextField
        icon={Mail}
        label="Son adresse"
        value={email}
        onChange={setEmail}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        returnKeyType="send"
        onSubmitEditing={() => valid && send()}
      />
      <Hint>
        {`Ce que vous notez pour ${contact.name} apparaîtra chez lui, sans vos comptes ni vos libellés.`}
      </Hint>
      <Refusal error={act.error} />
      <Button
        icon={Link2}
        label="Relier"
        busy={act.busy}
        disabled={!valid}
        onPress={send}
      />
    </PanelPage>
  )
}

const NEW = 'new'

/**
 * « Alex, c’est qui ? »: the owner's own contact for the one who asked, one
 * he has (not linked yet) or a new one under their name.
 */
export function AcceptLinkPage({
  request,
  act,
}: {
  request: { id: string; fromName: string }
  act: Act
}) {
  const theme = useTheme()
  const contacts = useQuery(everyContactQuery).data ?? []
  const firstName = request.fromName.split(' ')[0] ?? request.fromName
  // Contacts already linked can't take a second link.
  const free = contacts.filter(
    (contact) => contact.link === null && contact.archivedAt === null,
  )
  const same = free.find(
    (contact) => contact.name.toLowerCase() === firstName.toLowerCase(),
  )
  const [picked, setPicked] = useState<string | null>(null)
  const chosen = picked ?? same?.id ?? (free.length === 0 ? NEW : null)
  return (
    <PanelPage title={`${firstName}, c’est qui ?`}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={chosen ?? ''}
          onChange={setPicked}
          options={[
            ...free.map((contact) => ({
              value: contact.id,
              label: contact.name,
            })),
            {
              value: NEW,
              label: `Nouveau contact : ${firstName}`,
              icon: UserPlus,
              color: theme.primary,
            },
          ]}
        />
      </Card>
      <Refusal error={act.error} />
      <Button
        icon={Link2}
        label="Relier"
        busy={act.busy}
        disabled={chosen === null}
        onPress={() =>
          chosen !== null &&
          void act.act(
            () =>
              acceptLink(
                request.id,
                chosen === NEW
                  ? { contactName: firstName }
                  : { contactId: chosen },
              ),
            () => ({ text: `Relié à ${request.fromName}` }),
          )
        }
      />
    </PanelPage>
  )
}

/**
 * « Demander à Alex » (#580): what they still owe, then « Envoyer », which
 * tells them by email or on their phone, as they chose; never an amount.
 */
export function RequestPage({
  contact,
  claims,
  act,
}: {
  contact: ContactDto
  claims: RepaymentRequestStatusDto['claims']
  act: Act
}) {
  const theme = useTheme()
  return (
    <PanelPage title={`Demander à ${contact.name}`}>
      <Card style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
        {claims.map((claim) => (
          <View
            key={claim.id}
            accessible
            style={{
              minHeight: 54,
              gap: 10,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View style={{ flex: 1 }}>
              <T size={17} numberOfLines={1}>
                {claim.title}
              </T>
              <T size={14.5} color={theme.muted}>
                {shortDay(claim.bookedOn)}
              </T>
            </View>
            <T size={17} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
              {formatCents(claim.remainingCents)}
            </T>
          </View>
        ))}
      </Card>
      <View
        accessible
        style={{
          gap: 10,
          paddingHorizontal: 6,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <PersonDisc name={contact.name} size={28} linked />
        <T size={16} color={theme.muted} style={{ flex: 1 }}>
          {`${contact.name} est prévenu, sans aucun montant`}
        </T>
      </View>
      <Refusal error={act.error} />
      <Button
        icon={Send}
        label="Envoyer"
        busy={act.busy}
        onPress={() =>
          void act.act(
            () => askRepayment(contact.id),
            () => ({ text: `Envoyé à ${contact.name}` }),
          )
        }
      />
    </PanelPage>
  )
}
