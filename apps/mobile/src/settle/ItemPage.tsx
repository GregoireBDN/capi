import { formatCents } from '@capi/shared/money'
import { contextText, forgiveLabel } from '@capi/shared/owed-item'
import {
  Banknote,
  HandHeart,
  Handshake,
  Repeat,
  Undo2,
} from 'lucide-react-native'
import { View } from 'react-native'
import type { ReceivableDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { shortCents } from '#/owed/format'
import { PersonDisc } from '#/owed/PersonDisc'
import { forgiveItem, reclaimItem, unlinkPayment } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import type { Act } from './act'
import { Refusal } from './Parts'
import { PanelPage } from '#/ui/PanelPage'
import { Shared } from './Shared'

/** The pages an item's panel turns to. */
export type ItemScreen = 'transfer' | 'otherwise' | 'forgive' | 'dispute'

interface PageProps {
  item: ReceivableDto
  act: Act
}

/** Where the item stands, in two words over its figure. */
function standing(item: ReceivableDto, theme: Theme) {
  const mine = item.direction === 'owed_to_me'
  if (item.state === 'repaid')
    return { words: 'Remboursé', cents: item.amountCents, tone: theme.muted }
  if (item.state === 'forgiven')
    return { words: 'Abandonné', cents: item.forgivenCents, tone: theme.muted }
  return {
    words: mine
      ? `${item.contactName} vous doit`
      : `Vous devez à ${item.contactName}`,
    cents: item.leftCents,
    tone: mine ? theme.good : theme.amber,
  }
}

/**
 * One item of a person's page (#359, the owner's « A. Une feuille par
 * dépense »): who owes what is left, its expense and day, then « Virement
 * reçu », « Réglé autrement » or letting it go; what was repaid or let go
 * under them, each taken back. Every change's toast offers « Annuler »;
 * nothing is deleted, the item stays in the accounts.
 */
export function ItemPage({
  item,
  act,
  onOpen,
}: PageProps & { onOpen: (screen: ItemScreen) => void }) {
  const owedToMe = item.direction === 'owed_to_me'
  // Shared with a linked person (#561, #705): only the creditor lets go.
  const onlyTheyLetGo = !owedToMe && item.shared !== null
  const open = (screen: ItemScreen) => () => {
    haptic.open()
    onOpen(screen)
  }
  return (
    <PanelPage title={item.label}>
      <Standing item={item} />
      {item.shared && (
        <Shared item={item} act={act} onDispute={open('dispute')} />
      )}
      {item.state === 'open' && (
        <View style={{ gap: 8 }}>
          <Button
            icon={Handshake}
            label={owedToMe ? 'Virement reçu' : 'Virement fait'}
            onPress={open('transfer')}
          />
          <Button
            kind="quiet"
            icon={Banknote}
            label="Réglé autrement"
            onPress={open('otherwise')}
          />
          {!onlyTheyLetGo && (
            <Button
              kind="quiet"
              icon={HandHeart}
              label={forgiveLabel(item)}
              onPress={open('forgive')}
            />
          )}
        </View>
      )}
      {item.state === 'forgiven' && !onlyTheyLetGo && (
        <Button
          kind="quiet"
          icon={Undo2}
          label="Réclamer à nouveau"
          busy={act.busy}
          onPress={() => void reclaim(item, act)}
        />
      )}
      <Refusal error={act.error} />
      <History item={item} act={act} />
    </PanelPage>
  )
}

/** Claims again what was let go; « Annuler » lets it go again. */
const reclaim = (item: ReceivableDto, act: Act) =>
  act.act(
    () => reclaimItem(item.id),
    () => ({
      text:
        item.direction === 'owed_to_me'
          ? `Dette remise : ${item.contactName} vous doit ${formatCents(item.forgivenCents)}`
          : `Dette remise : ${formatCents(item.forgivenCents)} à ${item.contactName}`,
      undo: () =>
        forgiveItem(item.id, {
          amountCents: item.forgivenCents,
          note: item.forgivenNote,
        }),
    }),
  )

function Standing({ item }: { item: ReceivableDto }) {
  const theme = useTheme()
  const { words, cents, tone } = standing(item, theme)
  // The day never breaks in two.
  const day = shortDay(item.bookingDate).replace(' ', '\u00a0')
  const what = `${contextText(item)} · ${day}`
  return (
    <Card
      accessible
      accessibilityLabel={`${words} ${shortCents(cents)}, ${what}${item.origin === 'recurring' ? ', chaque mois' : ''}`}
      style={{ padding: 16, gap: 14 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <PersonDisc name={item.contactName} size={50} />
        <View style={{ flex: 1 }}>
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {words}
          </T>
          <T
            size={36}
            weight="figure"
            tabular
            color={tone}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {shortCents(cents)}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Disc
          size={30}
          icon={categoryIcon(item.category?.icon ?? null)}
          color={item.category?.color ?? null}
        />
        <T size={16.5} color={theme.muted} style={{ flex: 1 }}>
          {what}
        </T>
        {item.origin === 'recurring' && (
          <Repeat size={16} color={theme.muted} />
        )}
      </View>
      {item.note && (
        <T size={16} color={theme.muted}>
          « {item.note} »
        </T>
      )}
    </Card>
  )
}

/** What was repaid and let go, each with the key that takes it back. */
function History({ item, act }: PageProps) {
  const theme = useTheme()
  const owedToMe = item.direction === 'owed_to_me'
  if (item.payments.length === 0 && item.forgivenCents === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <T
        size={16}
        weight={600}
        color={theme.muted}
        accessibilityRole="header"
        style={{ paddingHorizontal: 6 }}
      >
        {item.forgivenCents > 0 ? 'Historique' : 'Remboursements'}
      </T>
      <Card style={{ paddingVertical: 4, paddingLeft: 14, paddingRight: 4 }}>
        {item.payments.map((payment) => (
          <Past
            key={payment.id}
            title={
              payment.mirrored
                ? `Réglé chez ${item.shared?.otherName ?? item.contactName}`
                : (payment.label ?? 'Réglé autrement')
            }
            day={shortDay(payment.paidOn)}
            amount={formatCents(payment.amountCents)}
            back={
              payment.mirrored
                ? null
                : {
                    label: 'Retirer',
                    run: () =>
                      void act.act(
                        () => unlinkPayment(payment.id),
                        () => ({ text: 'Remboursement retiré' }),
                      ),
                  }
            }
            busy={act.busy}
          />
        ))}
        {item.forgivenCents > 0 && (
          <Past
            title={
              item.forgivenNote
                ? `« ${item.forgivenNote} »`
                : owedToMe
                  ? 'Je ne me fais pas rembourser'
                  : 'Ne veut pas être remboursé'
            }
            day={item.forgivenAt ? shortDay(item.forgivenAt.slice(0, 10)) : ''}
            amount={`${formatCents(item.forgivenCents)} abandonnés`}
            // While some is still claimed; once nothing is, the key above.
            back={
              item.state === 'open'
                ? { label: 'Réclamer', run: () => void reclaim(item, act) }
                : null
            }
            busy={act.busy}
          />
        )}
      </Card>
    </View>
  )
}

function Past({
  title,
  day,
  amount,
  back,
  busy,
}: {
  title: string
  day: string
  amount: string
  back: { label: string; run: () => void } | null
  busy: boolean
}) {
  const theme = useTheme()
  const facts = [day, amount].filter(Boolean).join(' · ')
  return (
    <View
      style={{
        minHeight: 60,
        gap: 8,
        paddingVertical: 6,
        paddingRight: back ? 0 : 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View accessible style={{ flex: 1 }}>
        <T size={18} numberOfLines={2}>
          {title}
        </T>
        <T size={15.5} color={theme.muted} tabular numberOfLines={1}>
          {facts}
        </T>
      </View>
      {back && (
        <TextLink label={back.label} disabled={busy} onPress={back.run} />
      )}
    </View>
  )
}
