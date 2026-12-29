import {
  walletKeyRefusal,
  walletKeyTypeLabel,
} from '@capi/shared/crypto-sources'
import {
  EMPTY_WALLET_KEY,
  keyChains,
  keyScanText,
  keySubtitle,
  keyTitle,
  validateWalletKey,
  walletKeyBody,
} from '@capi/shared/crypto-wallet-keys'
import type { WalletKeyValues } from '@capi/shared/crypto-wallet-keys'
import { Copy, KeyRound, MoonStar, Plus, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Keyboard, Platform, View } from 'react-native'
import type { WalletKeyDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { shareText } from '#/lib/share-text'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { SaveDock } from '#/ui/KeyboardDock'
import { Row } from '#/ui/Row'
import { SwitchRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { KeyFields, XPUB_TYPE_LINES } from './KeyFields'
import { Refused } from '#/ui/PanelParts'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import {
  addWalletKey,
  afterCostChanged,
  refusalOf,
  removeWalletKey,
  syncWallet,
  updateWalletKey,
  walletKeysQuery,
} from './queries'

type Page = { on: 'list' } | { on: 'key' | 'type'; id: string } | { on: 'add' }

/** Why a key was refused, in the app's words. */
const keyFailure = (failure: unknown) =>
  walletKeyRefusal(refusalOf(failure)) ?? saveFailure(failure)

/** The keys read again, and what they read: balances follow a new key. */
function afterKeysChanged(accountId: string) {
  void queryClient.invalidateQueries({
    queryKey: walletKeysQuery(accountId).queryKey,
  })
  void syncWallet(accountId)
    .catch(() => undefined)
    .then(() => afterCostChanged())
}

/** « Type d’adresses   Native SegWit (bc1q…) », one line of a key's page. */
function Fact({
  label,
  value,
  warning = false,
}: {
  label: string
  value: string
  warning?: boolean
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 2, paddingVertical: 6 }}>
      <T size={15.5} color={theme.muted}>
        {label}
      </T>
      <T weight={500} color={warning ? theme.amber : theme.foreground}>
        {value}
      </T>
    </View>
  )
}

/** One key's page: the key whole, what it reads, its switch, « Retirer ». */
function KeyPage({
  accountId,
  walletKey,
  removable,
  writable,
  onBack,
  onType,
}: {
  accountId: string
  walletKey: WalletKeyDto
  /** Not the wallet's only key. */
  removable: boolean
  writable: boolean
  onBack: () => void
  onType: () => void
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const type = walletKeyTypeLabel(walletKey)
  const scan = keyScanText(walletKey)
  async function run(change: () => Promise<unknown>, said?: string) {
    if (busy) return
    setBusy(true)
    try {
      await change()
      haptic.done()
      if (said) toast({ text: said })
      afterKeysChanged(accountId)
      if (said) onBack()
    } catch (failure) {
      haptic.refused()
      toastFailed(keyFailure(failure))
    }
    setBusy(false)
  }
  const remove = () =>
    void run(() => removeWalletKey(accountId, walletKey.id), 'Clé retirée')
  const askRemove = () => {
    if (Platform.OS === 'web') return remove()
    Alert.alert(
      'Retirer cette clé ?',
      'Les avoirs lus avec elle ne seront plus synchronisés. Vous pourrez l’ajouter à nouveau.',
      [
        { text: 'Garder', style: 'cancel' },
        { text: 'Retirer', style: 'destructive', onPress: remove },
      ],
    )
  }
  return (
    <PanelPage title={keyTitle(walletKey)} back={backTo(onBack)}>
      <Card style={{ gap: 4, paddingVertical: 12, paddingHorizontal: 16 }}>
        <T size={15.5} color={theme.muted}>
          Clé publique
        </T>
        <T size={16} selectable accessibilityLabel="Clé publique, entière">
          {walletKey.publicKey}
        </T>
        <Button
          kind="quiet"
          icon={Copy}
          label="Copier la clé"
          onPress={() => {
            haptic.open()
            void shareText(walletKey.publicKey)
          }}
        />
      </Card>
      <Card style={{ paddingVertical: 8, paddingHorizontal: 16 }}>
        {type && <Fact label="Type d’adresses" value={type} />}
        <Fact label="Réseaux" value={keyChains(walletKey)} />
        {scan && (
          <Fact label="Dernier scan" value={scan.text} warning={scan.warning} />
        )}
      </Card>
      {writable && (
        <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
          <SwitchRow
            icon={MoonStar}
            color={theme.primary}
            label="Synchro hors connexion"
            value={walletKey.syncWhileAway}
            disabled={busy}
            onChange={(syncWhileAway) =>
              void run(() =>
                updateWalletKey(accountId, walletKey.id, { syncWhileAway }),
              )
            }
          />
        </Card>
      )}
      {writable && walletKey.format === 'xpub' && (
        <Button
          kind="quiet"
          label="Changer le type d’adresses"
          onPress={onType}
        />
      )}
      {writable && removable && (
        <Button
          kind="danger"
          icon={Trash2}
          label="Retirer la clé"
          busy={busy}
          onPress={askRemove}
        />
      )}
    </PanelPage>
  )
}

/** An xpub's address type, saved as it is chosen. */
function TypePage({
  accountId,
  walletKey,
  onBack,
}: {
  accountId: string
  walletKey: WalletKeyDto
  onBack: () => void
}) {
  const [busy, setBusy] = useState(false)
  const now = walletKey.detectingAddressType
    ? 'detect'
    : (XPUB_TYPE_LINES.find(
        (line) => line.value === walletKey.addressTypes?.[0],
      )?.value ?? null)
  return (
    <PanelPage title="Type d’adresses" back={backTo(onBack)}>
      <ChoiceRows
        options={XPUB_TYPE_LINES.map((line) => ({ ...line, disabled: busy }))}
        value={now}
        onChange={(addressType) => {
          setBusy(true)
          updateWalletKey(accountId, walletKey.id, { addressType })
            .then(() => {
              haptic.done()
              toast({ text: 'Type d’adresses enregistré' })
              afterKeysChanged(accountId)
              onBack()
            })
            .catch((failure: unknown) => {
              haptic.refused()
              toastFailed(keyFailure(failure))
              setBusy(false)
            })
        }}
      />
    </PanelPage>
  )
}

/** « Ajouter une clé publique » to a wallet already followed. */
function AddPage({
  accountId,
  provider,
  onBack,
}: {
  accountId: string
  provider?: string
  onBack: () => void
}) {
  const [values, setValues] = useState<WalletKeyValues>(EMPTY_WALLET_KEY)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const errors = validateWalletKey(values)
  function save() {
    setTried(true)
    if (busy || Object.keys(errors).length > 0) return
    setBusy(true)
    setRefusal(null)
    addWalletKey(accountId, walletKeyBody(values))
      .then(() => {
        haptic.done()
        toast({ text: 'Clé ajoutée' })
        Keyboard.dismiss()
        afterKeysChanged(accountId)
        onBack()
      })
      .catch((failure: unknown) => {
        haptic.refused()
        setRefusal(keyFailure(failure))
        setBusy(false)
      })
  }
  return (
    <>
      <PanelPage
        title="Ajouter une clé publique"
        back={backTo(onBack)}
        foot={150}
      >
        <KeyFields
          values={values}
          errors={tried ? errors : {}}
          provider={provider}
          autoFocus
          onChange={(change) => {
            setRefusal(null)
            setValues((before) => ({ ...before, ...change }))
          }}
        />
      </PanelPage>
      <SaveDock
        label="Ajouter"
        busy={busy}
        above={<Refused text={refusal} />}
        onSave={save}
      />
    </>
  )
}

/**
 * A wallet's public keys (#294), a half panel: the list, then a page per
 * key (the key whole, what it reads, « Synchro hors connexion », « Retirer
 * la clé » unless it is the last), an xpub's address type, and « Ajouter
 * une clé ».
 */
export function KeysPanel({
  accountId,
  keys,
  provider,
  writable,
}: {
  accountId: string
  keys: readonly WalletKeyDto[]
  /** The wallet's name, for « Où trouver ma clé ? ». */
  provider?: string
  writable: boolean
}) {
  const theme = useTheme()
  const [page, setPage] = useState<Page>({ on: 'list' })
  const toList = () => setPage({ on: 'list' })
  const shown = page.on === 'key' || page.on === 'type' ? page.id : null
  const walletKey = keys.find((key) => key.id === shown)
  if (page.on === 'add')
    return <AddPage accountId={accountId} provider={provider} onBack={toList} />
  if (walletKey && page.on === 'type')
    return (
      <TypePage
        accountId={accountId}
        walletKey={walletKey}
        onBack={() => setPage({ on: 'key', id: walletKey.id })}
      />
    )
  if (walletKey)
    return (
      <KeyPage
        accountId={accountId}
        walletKey={walletKey}
        removable={keys.length > 1}
        writable={writable}
        onBack={toList}
        onType={() => setPage({ on: 'type', id: walletKey.id })}
      />
    )
  return (
    <PanelPage
      title="Clés publiques"
      about="Une clé publique lit les soldes du wallet. Elle ne permet aucun envoi."
    >
      <Card style={{ paddingVertical: 4 }}>
        {keys.map((key) => (
          <Row
            key={key.id}
            leading={<Disc icon={KeyRound} color={theme.primary} />}
            title={keyTitle(key)}
            subtitle={keySubtitle(key)}
            onPress={() => {
              haptic.key()
              setPage({ on: 'key', id: key.id })
            }}
          />
        ))}
      </Card>
      {writable && (
        <Button
          kind="quiet"
          icon={Plus}
          label="Ajouter une clé"
          onPress={() => setPage({ on: 'add' })}
        />
      )}
    </PanelPage>
  )
}
