import { askedWhen } from '@capi/shared/owed-item'
import { useQuery } from '@tanstack/react-query'
import { Bell, Check, Link2, X } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import type { ContactDto, IncomingLinkDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { pale, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { toast, toastFailed } from '#/ui/Toast'
import { openAccept, openLink, openRequest } from './open'
import { PersonDisc } from './PersonDisc'
import { declineLink, repaymentRequestQuery, unlinkContact } from './queries'

/** One change on a link, said in a toast; a refusal too. */
function useLinkChange() {
  const [busy, setBusy] = useState(false)
  async function change(run: () => Promise<unknown>, text: string) {
    if (busy) return
    setBusy(true)
    try {
      await run()
      haptic.done()
      await refreshAll()
      toast({ text })
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    } finally {
      setBusy(false)
    }
  }
  return { busy, change }
}

/**
 * A person's link on their page (#561): « Relié à Alex », or the request
 * waiting, with « Délier » / « Annuler »; no link yet, the key that asks
 * for one. Nothing for an archived contact without a link.
 */
export function LinkLine({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const { busy, change } = useLinkChange()
  const { link } = contact
  if (!link) {
    if (contact.archivedAt !== null) return null
    return (
      <Button
        kind="quiet"
        icon={Link2}
        label="Relier à son compte Capi"
        onPress={() => openLink(contact.id)}
      />
    )
  }
  const linked = link.state === 'linked'
  const unlink = () =>
    void change(
      () => unlinkContact(contact.id),
      linked ? 'Délié' : 'Demande annulée',
    )
  function ask() {
    haptic.key()
    // A browser has no such question: that build is for screenshots only.
    if (!linked || Platform.OS === 'web') return unlink()
    Alert.alert(
      `Délier ${contact.name} ?`,
      'Vous ne verrez plus ce que l’autre note, ni lui ce que vous notez. Chacun garde son historique.',
      [
        { text: 'Garder', style: 'cancel' },
        { text: 'Délier', style: 'destructive', onPress: unlink },
      ],
    )
  }
  const words = linked
    ? `Relié${link.userName ? ` à ${link.userName}` : ''}`
    : `En attente de ${link.email}`
  return (
    <View
      style={{
        minHeight: 48,
        gap: 10,
        paddingHorizontal: 6,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Link2 size={20} color={linked ? theme.primary : theme.muted} />
      <T size={16.5} color={theme.muted} numberOfLines={2} style={{ flex: 1 }}>
        {words}
      </T>
      <TextLink
        label={linked ? 'Délier' : 'Annuler'}
        disabled={busy}
        onPress={ask}
      />
    </View>
  )
}

/**
 * « Demander » on a linked person's page (#580): the key opens what they
 * still owe; once sent, « Demandé hier » until the next request is allowed,
 * 7 days later. Nothing for a contact that is not linked.
 */
export function AskKey({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const linked = contact.link?.state === 'linked'
  const status = useQuery({
    ...repaymentRequestQuery(contact.id),
    enabled: linked && contact.owedToMeCents > 0,
  })
  if (!linked || !status.data) return null
  const { claims, lastRequestedAt, nextAllowedAt } = status.data
  if (nextAllowedAt && lastRequestedAt) {
    return (
      <View
        accessible
        style={{
          height: 52,
          borderRadius: 26,
          gap: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pale(theme.good, theme.background, theme),
        }}
      >
        <Check size={18} color={theme.good} strokeWidth={3} />
        <T size={17} weight={600} color={theme.good}>
          {`Demandé ${askedWhen(lastRequestedAt)}`}
        </T>
      </View>
    )
  }
  if (claims.length === 0) return null
  return (
    <Button
      icon={Bell}
      label="Demander"
      onPress={() => openRequest(contact.id)}
    />
  )
}

/** « Alex veut vous relier »: Non, or Accepter (then « Alex, c’est qui ? »). */
export function LinkRequestCard({ request }: { request: IncomingLinkDto }) {
  const theme = useTheme()
  const { busy, change } = useLinkChange()
  return (
    <Card
      style={{
        padding: 16,
        gap: 14,
        borderWidth: 2,
        borderColor: pale(theme.primary, theme.card, theme),
      }}
    >
      <View
        accessible
        style={{ gap: 12, flexDirection: 'row', alignItems: 'center' }}
      >
        <PersonDisc name={request.fromName} size={44} linked />
        <T size={18} style={{ flex: 1 }}>
          <T size={18} weight={600}>
            {request.fromName}
          </T>
          <T size={18} color={theme.muted}>
            {' veut vous relier'}
          </T>
        </T>
      </View>
      <View style={{ gap: 10, flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            icon={X}
            label="Non"
            busy={busy}
            onPress={() => {
              haptic.key()
              void change(() => declineLink(request.id), 'Demande refusée')
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            icon={Check}
            label="Accepter"
            onPress={() => openAccept(request)}
          />
        </View>
      </View>
    </Card>
  )
}
