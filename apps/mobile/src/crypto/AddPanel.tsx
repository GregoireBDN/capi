import { walletKeyRefusal } from '@capi/shared/crypto-sources'
import {
  CRYPTO_PROVIDERS,
  cryptoProviderName,
  cryptoSourceBody,
  EMPTY_CRYPTO_SOURCE,
  EMPTY_WALLET_KEY,
  guessCryptoSource,
  OTHER_PROVIDER,
  sourceChangeRefusal,
  validateCryptoSource,
  WALLET_KEYS_MAX,
} from '@capi/shared/crypto-wallet-keys'
import type {
  CryptoSourceValues,
  WalletKeyValues,
} from '@capi/shared/crypto-wallet-keys'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Landmark,
  PencilLine,
  Plus,
  TriangleAlert,
  Wallet,
} from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, View } from 'react-native'
import { createAccount, updateAccount } from '#/accounts/queries'
import type { AccountDto, ChangeCryptoSourceDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { toast } from '#/ui/Toast'
import { KeyFields } from './KeyFields'
import { AnswerKey, Named, PanelPage, Refused } from './PanelParts'
import {
  afterCostChanged,
  changeCryptoSource,
  cryptoSettingsQuery,
  refusalOf,
} from './queries'

type Page = 'source' | 'wallet' | 'keys' | 'exchange' | 'manual'
type Kind = 'wallet' | 'exchange'

const NAME_MAX = 100
/** Name of a manual account set up without one. */
const DEFAULT_MANUAL_NAME = 'Crypto'

const WORDS: Record<Kind, { title: string; name: string; other: string }> = {
  wallet: { title: 'Quel wallet ?', name: 'Nom du wallet', other: 'Un autre' },
  exchange: {
    title: 'Quelle plateforme ?',
    name: 'Nom de la plateforme',
    other: 'Une autre',
  },
}

const sourceFailure = (failure: unknown) => {
  const refusal = refusalOf(failure)
  return (
    walletKeyRefusal(refusal) ??
    sourceChangeRefusal(refusal) ??
    saveFailure(failure)
  )
}

/** Which platform or wallet: a known name, or one typed. */
function ProviderFields({
  kind,
  values,
  errors,
  set,
}: {
  kind: Kind
  values: CryptoSourceValues
  errors: { provider?: string; otherProvider?: string }
  set: (change: Partial<CryptoSourceValues>) => void
}) {
  const theme = useTheme()
  const words = WORDS[kind]
  return (
    <>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {[...CRYPTO_PROVIDERS[kind], OTHER_PROVIDER].map((name) => (
          <AnswerKey
            key={name}
            label={name === OTHER_PROVIDER ? words.other : name}
            icon={kind === 'wallet' ? Wallet : Landmark}
            color={kind === 'wallet' ? theme.chart1 : theme.chart7}
            chosen={values.provider === name}
            chevron={false}
            onPress={() => {
              if (values.provider !== name) haptic.choice()
              set({ provider: name })
            }}
          />
        ))}
      </View>
      {errors.provider && (
        <T
          size={15.5}
          color={theme.destructive}
          accessibilityRole="alert"
          style={{ paddingHorizontal: 6 }}
        >
          {errors.provider}
        </T>
      )}
      {values.provider === OTHER_PROVIDER && (
        <Named name={words.name}>
          <TextField
            icon={kind === 'wallet' ? Wallet : Landmark}
            label={kind === 'wallet' ? 'ex. Trust Wallet' : 'ex. Bitstamp'}
            accessibilityLabel={words.name}
            value={values.otherProvider}
            onChange={(otherProvider) => set({ otherProvider })}
            maxLength={NAME_MAX}
            autoFocus
            error={errors.otherProvider}
          />
        </Named>
      )}
    </>
  )
}

/** The keys typed when a wallet is set up: one block each, more on ask. */
function NewKeys({
  values,
  errors,
  set,
}: {
  values: CryptoSourceValues
  errors: ReturnType<typeof validateCryptoSource>['walletKeys']
  set: (change: Partial<CryptoSourceValues>) => void
}) {
  const theme = useTheme()
  const settings = useQuery(cryptoSettingsQuery)
  const keys = values.walletKeys
  const single = keys.length === 1
  const change = (index: number, patch: Partial<WalletKeyValues>) =>
    set({
      walletKeys: keys.map((key, at) =>
        at === index ? { ...key, ...patch } : key,
      ),
    })
  return (
    <>
      {settings.data?.walletSyncEnabled === false && (
        <T size={15.5} color={theme.amber} style={{ paddingHorizontal: 6 }}>
          Synchronisation désactivée sur ce serveur.
        </T>
      )}
      {keys.map((key, index) => (
        <View key={index} style={{ gap: 8 }}>
          <KeyFields
            name={single ? 'Clé publique' : `Clé publique ${index + 1}`}
            values={key}
            errors={errors?.[index] ?? {}}
            provider={cryptoProviderName(values)}
            onChange={(patch) => change(index, patch)}
          />
          {!single && (
            <TextLink
              label={`Retirer la clé ${index + 1}`}
              onPress={() =>
                set({ walletKeys: keys.filter((_, at) => at !== index) })
              }
            />
          )}
        </View>
      ))}
      {keys.length < WALLET_KEYS_MAX && (
        <Button
          kind="quiet"
          icon={Plus}
          label="Ajouter une autre clé"
          onPress={() => set({ walletKeys: [...keys, EMPTY_WALLET_KEY] })}
        />
      )}
    </>
  )
}

/** What each page's key says, and the page after it. */
function dockLabel(page: Page, linking: boolean): string {
  if (page === 'wallet') return 'Suivant'
  if (linking) return 'Relier'
  if (page === 'keys') return 'Ajouter le wallet'
  return page === 'exchange' ? 'Ajouter la plateforme' : 'Créer le compte'
}

/** Writes the account, or the new source of `account`; says what it did. */
async function write(values: CryptoSourceValues, account?: AccountDto) {
  const name = cryptoProviderName(values)
  const body = cryptoSourceBody(values)
  if (!account) {
    const created = await createAccount({
      name,
      type: 'crypto',
      institution: name,
      ...body,
    })
    return {
      id: created.id,
      said:
        values.cryptoKind === 'wallet'
          ? `Wallet « ${name} » ajouté`
          : `Plateforme « ${name} » ajoutée`,
    }
  }
  await changeCryptoSource(account.id, body as ChangeCryptoSourceDto)
  // The account shows its exchange or wallet: keep the name chosen here.
  if (name && name !== account.institution)
    await updateAccount(account.id, { institution: name }).catch(
      () => undefined,
    )
  return {
    id: account.id,
    said:
      values.cryptoKind === 'wallet'
        ? 'Compte relié au wallet : ses avoirs seront lus avec ses clés'
        : 'Compte relié à la plateforme',
  }
}

/**
 * « Ajouter des cryptos » (#295), a half panel, one decision per page:
 * where they come from, then the platform, the wallet and its public keys,
 * or a manual account whose first line is typed next. With `account`, a
 * manual account holding nothing is turned into a wallet or a platform
 * (#207). An exchange's export is imported on the web.
 */
export function AddPanel({
  account,
  held = 0,
}: {
  /** The manual account to link, instead of a new one. */
  account?: AccountDto
  /** Its lines typed by hand: it changes source only without any. */
  held?: number
}) {
  const theme = useTheme()
  const [page, setPage] = useState<Page>('source')
  const [values, setValues] = useState<CryptoSourceValues>(() =>
    account ? guessCryptoSource(account.institution) : EMPTY_CRYPTO_SOURCE,
  )
  const [manualName, setManualName] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const set = (change: Partial<CryptoSourceValues>) => {
    setRefusal(null)
    setValues((before) => ({ ...before, ...change }))
  }
  const go = (next: Page) => {
    setTried(false)
    setRefusal(null)
    setPage(next)
  }
  const choose = (cryptoKind: Kind) => {
    haptic.choice()
    // A guess made from the account's name stays; another kind starts over.
    if (values.cryptoKind !== cryptoKind)
      setValues({ ...EMPTY_CRYPTO_SOURCE, cryptoKind })
    go(cryptoKind)
  }
  const errors = validateCryptoSource(values, { withSource: page === 'keys' })
  const shown = tried ? errors : {}

  async function run(change: () => Promise<{ id: string; said: string }>) {
    if (busy) return
    setBusy(true)
    setRefusal(null)
    try {
      const done = await change()
      haptic.done()
      toast({ text: done.said })
      Keyboard.dismiss()
      void queryClient.invalidateQueries({ queryKey: ['accounts'] })
      void afterCostChanged()
      return done.id
    } catch (failure) {
      haptic.refused()
      setRefusal(sourceFailure(failure))
      setBusy(false)
      return null
    }
  }
  async function save() {
    setTried(true)
    if (page === 'manual') {
      const name = manualName.trim() || DEFAULT_MANUAL_NAME
      const id = await run(async () => {
        const created = await createAccount({
          name,
          type: 'crypto',
          institution: manualName.trim() || null,
          cryptoSource: 'manual',
        })
        return { id: created.id, said: `Compte « ${name} » créé` }
      })
      // Its first line is typed next, in the line's own panel.
      if (id) router.replace({ pathname: '/avoir', params: { account: id } })
      return
    }
    if (Object.keys(errors).length > 0) return
    if (page === 'wallet') return go('keys')
    const id = await run(() => write(values, account))
    if (!id) return
    router.back()
    if (!account) router.push(`/accounts/${id}`)
  }

  if (account && held > 0)
    return (
      <PanelPage title="Relier à quoi ?">
        <EmptyState
          icon={TriangleAlert}
          title="Ce compte a des avoirs saisis à la main"
        >
          <T style={{ textAlign: 'center' }}>Supprimez-les d’abord.</T>
        </EmptyState>
      </PanelPage>
    )
  if (page === 'source')
    return (
      <PanelPage
        title={
          account
            ? `Relier ${account.name} à quoi ?`
            : 'D’où viennent ces cryptos ?'
        }
        heading={
          account && (
            <>
              Relier{' '}
              <T size={22} weight={600} color={theme.primary}>
                {account.name}
              </T>{' '}
              à quoi ?
            </>
          )
        }
      >
        <AnswerKey
          label="Une plateforme"
          hint="Binance, Coinbase…"
          icon={Landmark}
          color={theme.chart7}
          chosen={values.cryptoKind === 'exchange'}
          onPress={() => choose('exchange')}
        />
        <AnswerKey
          label="Un wallet"
          hint="Ledger, MetaMask…"
          icon={Wallet}
          color={theme.chart1}
          chosen={values.cryptoKind === 'wallet'}
          onPress={() => choose('wallet')}
        />
        {!account && (
          <AnswerKey
            label="Saisie manuelle"
            hint="Un actif et sa quantité"
            icon={PencilLine}
            color={theme.chart4}
            chosen={false}
            onPress={() => {
              haptic.choice()
              go('manual')
            }}
          />
        )}
      </PanelPage>
    )
  return (
    <>
      <PanelPage
        title={
          page === 'keys'
            ? 'Ses clés publiques'
            : page === 'manual'
              ? 'Saisie manuelle'
              : WORDS[page].title
        }
        onBack={() => go(page === 'keys' ? 'wallet' : 'source')}
        foot={150}
      >
        {page === 'manual' && (
          <Named name="Nom du compte (facultatif)">
            <TextField
              icon={PencilLine}
              label={`ex. ${DEFAULT_MANUAL_NAME}`}
              accessibilityLabel="Nom du compte"
              value={manualName}
              onChange={setManualName}
              maxLength={NAME_MAX}
            />
          </Named>
        )}
        {(page === 'wallet' || page === 'exchange') && (
          <ProviderFields
            kind={page}
            values={values}
            errors={shown}
            set={set}
          />
        )}
        {page === 'keys' && (
          <NewKeys values={values} errors={shown.walletKeys} set={set} />
        )}
      </PanelPage>
      <SaveDock
        label={dockLabel(page, account !== undefined)}
        busy={busy}
        above={<Refused text={refusal} />}
        onSave={() => void save()}
      />
    </>
  )
}
