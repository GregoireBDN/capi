import { QUESTIONS } from '@capi/shared/questions'
import { ask } from '#/lib/ask'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CreditCard } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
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
import type { CaptureInboxLineDto, CategoryDto } from '#/api/types.gen'
import {
  captureInboxQuery,
  deleteCapture,
  fileCapture,
} from '#/capture/queries'
import { SOURCE_ICONS } from '#/capture/source-icons'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { CategoryPicker } from '#/ui/CategoryPicker'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { DockFade } from '#/ui/DockFade'
import { SaveDock } from '#/ui/KeyboardDock'
import { Sheet } from '#/ui/Sheet'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { Toggle } from '#/ui/Toggle'
import { PANEL_ROOM } from '#/ui/PanelTop'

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

/** Up to this width (a small phone) the words are written smaller. */
const NARROW = 340

/**
 * The category picked, over « Valider », in sight wherever the list is, and
 * « Toujours » beside it (`null`: a rule files this merchant there already).
 */
function ChosenRow({
  category,
  always,
  onAlways,
}: {
  category: CategoryDto | undefined
  always: boolean | null
  onAlways: (always: boolean) => void
}) {
  const narrow = useWindowDimensions().width <= NARROW
  return (
    <>
      <DockFade />
      {category && (
        <Card
          style={{
            minHeight: 56,
            gap: 11,
            paddingVertical: 6,
            paddingHorizontal: 14,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {/* No room for it there: the name would break in a word. */}
          {!narrow && (
            <Disc icon={categoryIcon(category.icon)} color={category.color} />
          )}
          <T
            size={narrow ? 15.5 : 17}
            weight={500}
            maxFontSizeMultiplier={TIGHT_TEXT}
            numberOfLines={2}
            style={{ flex: 1, minWidth: 0 }}
          >
            {category.name}
          </T>
          {always !== null && (
            <>
              <T size={narrow ? 15.5 : 17} maxFontSizeMultiplier={TIGHT_TEXT}>
                Toujours
              </T>
              <Toggle
                label={`Toujours dans ${category.name}`}
                value={always}
                onChange={onAlways}
              />
            </>
          )}
        </Card>
      )}
    </>
  )
}

const askDelete = (run: () => void) =>
  ask({ question: QUESTIONS.capture(), run })

/**
 * One captured payment, opened from « Paiements notés » (#1017): the payment
 * on top, every category it can go in (the rule's picked to start with;
 * money in is an income or a refund, #1834). Once one is picked, it shows at
 * the foot with « Toujours », to file the merchant there from now on, over
 * « Valider »; « Supprimer » under it (#1555, the same as the web).
 */
export default function SheetConfirm() {
  const theme = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const line = useQuery(captureInboxQuery).data?.find((one) => one.id === id)
  const categories = useQuery(categoriesQuery).data ?? []
  const [picked, setPicked] = useState<string | null>(null)
  const [always, setAlways] = useState(false)
  const [account, setAccount] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!line) return <Sheet>{null}</Sheet>
  const { merchant } = line

  const chosen = categories.find(
    ({ id: own }) => own === (picked ?? line.categoryId),
  )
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
          // The dock: « Supprimer » alone, then all three.
          paddingBottom: chosen ? 250 : 110,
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
        <CategoryPicker
          categories={categories}
          kinds={captureKinds(line)}
          moneyIn={isMoneyIn(line)}
          value={chosen?.id ?? null}
          onPick={(category) => {
            setPicked(category.id)
            setAlways(false)
          }}
        />
      </ScrollView>
      <SaveDock
        above={
          <ChosenRow
            category={chosen}
            always={ruled ? null : always}
            onAlways={setAlways}
          />
        }
        label="Valider"
        onSave={chosen && validate}
        onDelete={() =>
          askDelete(
            () => void run(() => deleteCapture(id), 'Paiement supprimé'),
          )
        }
        busy={busy}
      />
    </Sheet>
  )
}
