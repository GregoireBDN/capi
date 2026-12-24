import { parseAmountToCents } from '@capi/shared/amounts'
import {
  formatPrice,
  formatPriceAge,
  parsePriceInput,
  parseQuantityInput,
} from '@capi/shared/crypto-format'
import {
  firstStepWithError,
  holdingDraft,
  holdingEditorTitle,
  holdingFormErrors,
  holdingSteps,
  manualPriceHint,
  stepErrors,
} from '@capi/shared/crypto-holding-form'
import type {
  HoldingFormErrors,
  HoldingStep,
} from '@capi/shared/crypto-holding-form'
import { router } from 'expo-router'
import { Hash, MapPin, NotebookPen, PiggyBank, Tag } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Alert, Keyboard, Platform, View } from 'react-native'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'
import { AssetSearch } from './AssetSearch'
import type { Asset } from './AssetSearch'
import { CoinLogo } from './CoinLogo'
import { PanelPage } from './PanelParts'
import {
  afterCostChanged,
  removeHolding,
  saveHolding,
  setManualPrice,
} from './queries'

const NOTE_MAX = 500
const LOCATION_MAX = 100

type Draft = ReturnType<typeof holdingDraft>

/** The asset chosen, at the top of the later steps, then its price. */
function Recap({
  asset,
  holding,
}: {
  asset: Asset
  holding?: ValuedHoldingDto
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <View
        accessible
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <CoinLogo symbol={asset.symbol} size={36} />
        <T weight={600}>{asset.symbol}</T>
        <T color={theme.muted} numberOfLines={1} style={{ flex: 1 }}>
          {asset.name}
        </T>
      </View>
      {/* The row shows no price (#323): it is here. */}
      {holding?.priceEur && holding.priceFetchedAt && (
        <T size={16} color={theme.muted} tabular>
          {`Cours ${formatPrice(holding.priceEur)} · ${
            holding.priceSource === 'manual' ? 'manuel, ' : ''
          }${formatPriceAge(holding.priceFetchedAt, new Date())}`}
        </T>
      )}
    </View>
  )
}

/** A field under its name, said once: the field's own words are an example. */
function Named({ name, children }: { name: string; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <T
        size={16}
        weight={500}
        color={theme.muted}
        style={{ paddingHorizontal: 6 }}
      >
        {name}
      </T>
      {children}
    </View>
  )
}

/** Why a save was refused, said aloud over the keys. */
function Refused({ text }: { text: string | null }) {
  const theme = useTheme()
  if (!text) return null
  return (
    <T
      size={16}
      weight={500}
      color={theme.destructive}
      accessibilityRole="alert"
      style={{ textAlign: 'center' }}
    >
      {text}
    </T>
  )
}

interface FieldsProps {
  draft: Draft
  set: (change: Partial<Draft>) => void
  /** The errors to show: those of a page whose key was pressed. */
  shown: HoldingFormErrors
}

/** The quantity, exact text, and optionally what was paid for it. */
function AmountFields({
  draft,
  set,
  shown,
  autoFocus,
}: FieldsProps & { autoFocus: boolean }) {
  return (
    <>
      <Named name={`Quantité${draft.asset ? ` en ${draft.asset.symbol}` : ''}`}>
        <TextField
          icon={Hash}
          label="ex. 0,125"
          accessibilityLabel="Quantité"
          value={draft.quantity}
          onChange={(quantity) => set({ quantity })}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          error={shown.quantity}
        />
      </Named>
      <Named name="Montant investi, en euros (facultatif)">
        <TextField
          icon={PiggyBank}
          label="ex. 1 500"
          accessibilityLabel="Montant investi, en euros"
          value={draft.invested}
          onChange={(invested) => set({ invested })}
          keyboardType="decimal-pad"
          error={shown.invested}
          hint="Total payé pour cet avoir, pour calculer le résultat."
        />
      </Named>
    </>
  )
}

/** Where it is held, a price typed by hand when none is fetched, a note. */
function DetailFields({
  draft,
  set,
  shown,
  priceApiEnabled,
}: FieldsProps & {
  /** Null when the price is fetched: no field for it. */
  priceApiEnabled: boolean | null
}) {
  return (
    <>
      <Named name="Sous-compte (facultatif)">
        <TextField
          icon={MapPin}
          label="ex. Spot, Bitcoin 1"
          accessibilityLabel="Sous-compte"
          value={draft.location}
          onChange={(location) => set({ location })}
          maxLength={LOCATION_MAX}
          hint="Distingue un même actif détenu à plusieurs endroits de ce compte."
        />
      </Named>
      {priceApiEnabled !== null && (
        <Named name="Cours manuel, en euros par unité">
          <TextField
            icon={Tag}
            label="ex. 0,00123"
            accessibilityLabel="Cours manuel, en euros par unité"
            value={draft.price}
            onChange={(price) => set({ price })}
            keyboardType="decimal-pad"
            error={shown.price}
            hint={manualPriceHint(priceApiEnabled)}
          />
        </Named>
      )}
      <Named name="Note (facultatif)">
        <TextField
          icon={NotebookPen}
          label="Note"
          value={draft.note}
          onChange={(note) => set({ note })}
          maxLength={NOTE_MAX}
        />
      </Named>
    </>
  )
}

/** A line's own delete question; a browser has none (screenshots only). */
function askDelete(holding: ValuedHoldingDto, remove: () => void) {
  haptic.key()
  if (Platform.OS === 'web') return remove()
  Alert.alert(
    `Supprimer ${holding.symbol}${holding.location ? ` (${holding.location})` : ''} ?`,
    'La valeur du compte sera recalculée sans cet avoir. Les valeurs passées sont conservées.',
    [
      { text: 'Garder', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: remove },
    ],
  )
}

/**
 * Adds, corrects or deletes a line typed by hand on a crypto account, one
 * decision a page (#323): the asset (its search alone on the page), then
 * the quantity and optionally the amount invested, then where it is held,
 * a price typed by hand when prices are not fetched, and a note. A line
 * being corrected keeps its asset and opens at its quantity.
 */
export function HoldingForm({
  accountId,
  holding,
  priceApiEnabled,
}: {
  accountId: string
  /** The line to correct; a new one without it. */
  holding?: ValuedHoldingDto
  /** Without the price service, prices are typed by hand. */
  priceApiEnabled: boolean
}) {
  const steps = holdingSteps(holding !== undefined)
  const [step, setStep] = useState<HoldingStep>(steps[0])
  const [draft, setDraft] = useState<Draft>(() => holdingDraft(holding))
  const [tried, setTried] = useState<ReadonlySet<HoldingStep>>(new Set())
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const set = (change: Partial<Draft>) =>
    setDraft((before) => ({ ...before, ...change }))
  const showPrice =
    !priceApiEnabled || (holding !== undefined && holding.priceEur === null)
  const errors = holdingFormErrors({
    hasAsset: draft.asset !== null,
    quantity: draft.quantity,
    invested: draft.invested,
    price: draft.price,
    showPrice,
  })
  const index = steps.indexOf(step)
  const last = index === steps.length - 1
  const shown = tried.has(step) ? stepErrors(errors, step) : {}

  async function run(change: () => Promise<unknown>, said: string) {
    if (busy) return
    setBusy(true)
    setRefusal(null)
    try {
      await change()
      haptic.done()
      void afterCostChanged()
      toast({ text: said })
      Keyboard.dismiss()
      router.back()
    } catch (failure) {
      haptic.refused()
      setRefusal(saveFailure(failure))
      setBusy(false)
    }
  }
  async function write(asset: Asset, quantity: string) {
    const saved = await saveHolding(accountId, holding?.id, {
      assetId: asset.id,
      symbol: asset.symbol,
      name: asset.name,
      quantity,
      location: draft.location.trim(),
      investedCents:
        draft.invested.trim() === ''
          ? null
          : parseAmountToCents(draft.invested),
      note: draft.note.trim() || null,
    })
    const manual = showPrice ? parsePriceInput(draft.price) : null
    if (manual && draft.price.trim() !== '')
      await setManualPrice(saved.assetId, manual)
  }
  // « Suivant » moves on once the page is right; the last one saves, back
  // to the first page that still lacks something.
  function next() {
    setTried((current) => new Set(current).add(step))
    if (!last) {
      if (Object.keys(stepErrors(errors, step)).length === 0)
        setStep(steps[index + 1])
      return
    }
    const wrong = firstStepWithError(errors, steps)
    const quantity = parseQuantityInput(draft.quantity)
    const asset = draft.asset
    if (wrong || !asset || quantity === null) {
      setTried(new Set(steps))
      if (wrong) setStep(wrong)
      return
    }
    void run(
      () => write(asset, quantity),
      holding ? `${asset.symbol} modifié` : `${asset.symbol} ajouté`,
    )
  }
  const remove = () =>
    holding &&
    void run(
      () => removeHolding(accountId, holding.id),
      `${holding.symbol} supprimé`,
    )
  return (
    <>
      <PanelPage
        title={holdingEditorTitle(holding)}
        onBack={index > 0 ? () => setStep(steps[index - 1]) : undefined}
        foot={holding ? 250 : 190}
      >
        {step === 'asset' && (
          <AssetSearch
            onPick={(asset) => {
              set({ asset })
              setStep('amount')
            }}
          />
        )}
        {step !== 'asset' && draft.asset && (
          <Recap asset={draft.asset} holding={holding} />
        )}
        {step === 'amount' && (
          <AmountFields
            draft={draft}
            set={set}
            shown={shown}
            autoFocus={!holding}
          />
        )}
        {step === 'details' && (
          <DetailFields
            draft={draft}
            set={set}
            shown={shown}
            priceApiEnabled={showPrice ? priceApiEnabled : null}
          />
        )}
      </PanelPage>
      {step !== 'asset' && (
        <SaveDock
          label={last ? 'Enregistrer' : 'Suivant'}
          onSave={next}
          busy={busy}
          above={<Refused text={refusal} />}
          onDelete={holding ? () => askDelete(holding, remove) : undefined}
        />
      )}
    </>
  )
}
