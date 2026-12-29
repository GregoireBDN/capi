import { CRYPTO_CHAIN_LABELS, EVM_CHAINS } from '@capi/shared/crypto-sources'
import type { CryptoChain } from '@capi/shared/crypto-sources'
import {
  contractError,
  tokenDetails,
  tokenRefusal,
} from '@capi/shared/crypto-wallet-keys'
import { FileCode, Plus, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { AddWalletTokenDto, WalletTokenDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { SaveDock } from '#/ui/KeyboardDock'
import { PillChoice } from '#/ui/PillChoice'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { TextField } from '#/ui/TextField'
import { toast, toastFailed } from '#/ui/Toast'
import { AssetSearch } from './AssetSearch'
import { CoinLogo } from './CoinLogo'
import { Named, Refused } from '#/ui/PanelParts'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import {
  addWalletToken,
  afterCostChanged,
  refusalOf,
  removeWalletToken,
  syncWallet,
  walletTokensQuery,
} from './queries'

const tokenFailure = (failure: unknown) =>
  tokenRefusal(refusalOf(failure)) ?? saveFailure(failure)

/** The list read again, then the wallet: a new token shows its balance. */
function afterTokensChanged(accountId: string) {
  void queryClient.invalidateQueries({
    queryKey: walletTokensQuery(accountId).queryKey,
  })
  void syncWallet(accountId)
    .catch(() => undefined)
    .then(() => afterCostChanged())
}

const WAYS = [
  { value: 'name', label: 'Par son nom' },
  { value: 'contract', label: 'Par son contrat' },
] as const

/**
 * « Ajouter un jeton »: found by its name (read on every EVM chain of the
 * wallet where it exists), or by its contract address on one chain (#269),
 * for a token the price service does not know.
 */
function AddPage({
  accountId,
  chains,
  onBack,
}: {
  accountId: string
  /** The chains the wallet's addresses are read on. */
  chains: readonly CryptoChain[]
  onBack: () => void
}) {
  const [way, setWay] = useState<'name' | 'contract'>('name')
  const [contract, setContract] = useState('')
  const [chain, setChain] = useState<CryptoChain>(chains[0])
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const fault = contractError(contract)
  function add(body: AddWalletTokenDto) {
    if (busy) return
    setBusy(true)
    setRefusal(null)
    addWalletToken(accountId, body)
      .then((token) => {
        haptic.done()
        toast({ text: `Crypto ajoutée · ${token.symbol}` })
        Keyboard.dismiss()
        afterTokensChanged(accountId)
        onBack()
      })
      .catch((failure: unknown) => {
        haptic.refused()
        setRefusal(tokenFailure(failure))
        setBusy(false)
      })
  }
  return (
    <>
      <PanelPage title="Ajouter un jeton" back={backTo(onBack)} foot={150}>
        <PillChoice
          label="Trouver le jeton"
          options={WAYS}
          value={way}
          onChange={(next) => {
            setRefusal(null)
            setWay(next)
          }}
          centred
        />
        {way === 'name' ? (
          <>
            <AssetSearch
              onPick={(asset) =>
                add({
                  assetId: asset.id,
                  symbol: asset.symbol,
                  name: asset.name,
                })
              }
            />
            <Refused text={refusal} />
          </>
        ) : (
          <>
            <Named name="Adresse du contrat">
              <TextField
                icon={FileCode}
                label="0x…"
                accessibilityLabel="Adresse du contrat"
                value={contract}
                onChange={(text) => {
                  setRefusal(null)
                  setContract(text)
                }}
                autoCapitalize="none"
                autoCorrect={false}
                error={tried ? fault : null}
                hint="Celle que montre l’explorateur de la chaîne (Etherscan…)."
              />
            </Named>
            <Named name="Chaîne">
              <ChoiceRows
                options={chains.map((value) => ({
                  value,
                  label: CRYPTO_CHAIN_LABELS[value],
                }))}
                value={chain}
                onChange={setChain}
              />
            </Named>
          </>
        )}
      </PanelPage>
      {way === 'contract' && (
        <SaveDock
          label="Ajouter"
          busy={busy}
          above={<Refused text={refusal} />}
          onSave={() => {
            setTried(true)
            if (!fault) add({ contract: contract.trim(), chain })
          }}
        />
      )}
    </>
  )
}

/**
 * The tokens a wallet reads beside its chains' own coins (#269), a half
 * panel: the list, each with « Ne plus lire », and « Ajouter un jeton ».
 */
export function TokensPanel({
  accountId,
  tokens,
  chains,
  writable,
}: {
  accountId: string
  tokens: readonly WalletTokenDto[]
  /** The EVM chains of the wallet's keys. */
  chains: readonly CryptoChain[]
  writable: boolean
}) {
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  if (adding)
    return (
      <AddPage
        accountId={accountId}
        chains={chains.length > 0 ? chains : EVM_CHAINS}
        onBack={() => setAdding(false)}
      />
    )
  const remove = (token: WalletTokenDto) => {
    if (busy) return
    setBusy(token.id)
    removeWalletToken(accountId, token.id)
      .then(() => {
        haptic.done()
        toast({ text: `Crypto retirée · ${token.symbol}` })
        afterTokensChanged(accountId)
      })
      .catch((failure: unknown) => {
        haptic.refused()
        toastFailed(tokenFailure(failure))
      })
      .finally(() => setBusy(null))
  }
  return (
    <PanelPage
      title="Jetons"
      about="ETH, BNB et POL sont toujours lus. Ajoutez les jetons ERC-20 / BEP-20 de vos adresses."
    >
      {tokens.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {tokens.map((token) => (
            <Row
              key={token.id}
              leading={<CoinLogo symbol={token.symbol} size={40} />}
              title={
                token.name === token.symbol
                  ? token.symbol
                  : `${token.symbol} · ${token.name}`
              }
              subtitle={tokenDetails(token) || undefined}
              trailing={
                writable && (
                  <View style={{ opacity: busy === token.id ? 0.4 : 1 }}>
                    <RoundKey
                      icon={Trash2}
                      label={`Ne plus lire ${token.symbol}`}
                      disabled={busy !== null}
                      onPress={() => remove(token)}
                    />
                  </View>
                )
              }
            />
          ))}
        </Card>
      )}
      {writable && (
        <Button
          kind="quiet"
          icon={Plus}
          label="Ajouter un jeton"
          onPress={() => setAdding(true)}
        />
      )}
    </PanelPage>
  )
}
