import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CreditCard, Repeat } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, ScrollView, View } from 'react-native'
import { amountText } from '@capi/shared/amount-text'
import { currentDay } from '@capi/shared/calendar'
import {
  captureKinds,
  cardAccounts,
  foreignAmount,
  isMoneyIn,
  SOURCE_LABELS,
} from '@capi/shared/captures'
import { formatShortDay } from '@capi/shared/period'
import { CategoryTiles } from '#/add/CategoryTiles'
import { shortcutsOf } from '#/add/draft'
import { suggestionsQuery } from '#/add/queries'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import {
  captureInboxQuery,
  deleteCapture,
  fileCapture,
} from '#/capture/queries'
import { SOURCE_ICONS } from '#/capture/source-icons'
import { KindTiles } from '#/categories/KindTiles'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { SaveDock } from '#/ui/KeyboardDock'
import { SwitchRow } from '#/ui/SettingRow'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { PANEL_ROOM } from '#/ui/PanelTop'

type Kind = ReturnType<typeof captureKinds>[number]
const EXPENSE_ONLY: readonly Kind[] = ['expense']

/** The payment, as the phone captured it. */
function Payment({ line }: { line: CaptureInboxLineDto }) {
  const theme = useTheme()
  const facts = [
    formatShortDay(line.day, currentDay().slice(0, 4)),
    line.card,
    SOURCE_LABELS[line.source],
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <Disc icon={SOURCE_ICONS[line.source]} color={theme.primary} size={54} />
      <T size={18} weight={500} numberOfLines={1} style={{ marginTop: 4 }}>
        {line.merchant}
      </T>
      <T size={34} weight={700} tabular numberOfLines={1}>
        {foreignAmount(line) ?? amountText(line.amountCents)}
      </T>
      <T size={15.5} color={theme.panelMuted} numberOfLines={1}>
        {facts}
      </T>
    </View>
  )
}

/** A card seen for the first time: which account it pays from (#1018). */
function CardQuestion({
  card,
  value,
  onChange,
}: {
  card: string
  value: string | null
  onChange: (accountId: string) => void
}) {
  const theme = useTheme()
  const accounts = cardAccounts(useQuery(accountsQuery).data ?? [])
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 6 }}>
        <CreditCard size={19} color={theme.primary} />
        <T size={16} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
          {card}
        </T>
        <T size={16} color={theme.panelMuted}>
          paie depuis
        </T>
      </View>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={value}
          onChange={onChange}
          options={accounts.map(({ id, name, type }) => ({
            value: id,
            label: name,
            icon: ACCOUNT_ICONS[type].icon,
            color: theme[ACCOUNT_ICONS[type].tone],
          }))}
        />
      </Card>
    </View>
  )
}

/** Asks before a payment is deleted; a browser has no such question. */
function askDelete(run: () => void) {
  haptic.key()
  if (Platform.OS === 'web') return run()
  Alert.alert('Supprimer ce paiement ?', undefined, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Supprimer', style: 'destructive', onPress: run },
  ])
}

/**
 * One captured payment, opened from « À confirmer » (#1017): the payment on
 * top, every category of its kind (the rule's picked to start with, the most
 * used first; money in is a revenue or a refund, #1834), « Toujours » to file the merchant there from now on, then
 * « Valider » or « Supprimer ».
 */
export default function SheetConfirm() {
  const theme = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const line = useQuery(captureInboxQuery).data?.find((one) => one.id === id)
  const categories = useQuery(categoriesQuery).data ?? []
  const [pickedKind, setPickedKind] = useState<Kind | null>(null)
  const kinds = line ? captureKinds(line) : EXPENSE_ONLY
  const ruledKind = categories.find((own) => own.id === line?.categoryId)?.kind
  const kind =
    pickedKind ?? kinds.find((own) => own === ruledKind) ?? kinds[0]
  const { all } = shortcutsOf(
    categories,
    useQuery(suggestionsQuery(kind)).data,
    kind,
  )
  const [picked, setPicked] = useState<string | null>(null)
  const [always, setAlways] = useState(false)
  const [account, setAccount] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!line) return <Sheet>{null}</Sheet>
  const { merchant } = line

  const chosen = all.find(({ id: own }) => own === (picked ?? line.categoryId))
  // The rule already files this merchant there: no « Toujours ».
  const ruled = chosen !== undefined && chosen.id === line.categoryId
  const askCard = line.newCard && line.card !== null
  const accountId = account ?? line.accountId

  /** Runs a write, closes on success, says why on failure. */
  async function run(write: () => Promise<unknown>, said: string) {
    setBusy(true)
    setError(null)
    try {
      await write()
      haptic.done()
      router.back()
      toast({ text: said })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }
  function validate() {
    if (!chosen) return
    void run(
      () =>
        fileCapture({
          id,
          merchant,
          categoryId: chosen.id,
          always: always && !ruled,
          ...(askCard && accountId ? { accountId } : {}),
        }),
      `Classé dans ${chosen.name}`,
    )
  }
  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          ...PANEL_ROOM,
          paddingBottom: 170,
          gap: 18,
        }}
      >
        <Payment line={line} />
        {askCard && (
          <CardQuestion
            card={line.card ?? ''}
            value={accountId}
            onChange={setAccount}
          />
        )}
        {!ruled && (
          <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
            <SwitchRow
              icon={Repeat}
              color={theme.chart1}
              label={chosen ? `Toujours dans ${chosen.name}` : 'Toujours ici'}
              value={always}
              onChange={setAlways}
            />
          </Card>
        )}
        {error && (
          <T
            size={16}
            weight={500}
            color={theme.destructive}
            accessibilityRole="alert"
            style={{ textAlign: 'center' }}
          >
            {error}
          </T>
        )}
        {kinds.length > 1 && (
          <KindTiles
            moneyIn={isMoneyIn(line)}
            kinds={kinds}
            value={kind}
            onChange={setPickedKind}
          />
        )}
        <CategoryTiles
          shortcuts={all.map((category) => ({ label: null, category }))}
          isChosen={({ category }) => category.id === chosen?.id}
          waiting={!chosen}
          missing={false}
          onPick={({ category }) => {
            haptic.choice()
            setPicked(category.id)
            setAlways(false)
          }}
        />
      </ScrollView>
      <SaveDock
        label="Valider"
        onSave={validate}
        onDelete={() =>
          askDelete(
            () => void run(() => deleteCapture(id), 'Paiement supprimé'),
          )
        }
        busy={busy}
        disabled={!chosen}
      />
    </Sheet>
  )
}
