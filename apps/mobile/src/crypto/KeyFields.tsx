import {
  CRYPTO_CHAIN_LABELS,
  EVM_CHAINS,
  publicKeyFormat,
  WALLET_KEY_HELP,
  XPUB_ADDRESS_TYPE_OPTIONS,
} from '@capi/shared/crypto-sources'
import type { CryptoChain } from '@capi/shared/crypto-sources'
import { bitcoinKeyWords } from '@capi/shared/crypto-wallet-keys'
import type {
  WalletKeyErrors,
  WalletKeyValues,
} from '@capi/shared/crypto-wallet-keys'
import { Check, KeyRound, Tag } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { ChoiceRows } from '#/ui/Choices'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { Named } from '#/ui/PanelParts'

const LABEL_MAX = 100

/** An xpub's address types, as lines to choose from. */
export const XPUB_TYPE_LINES = XPUB_ADDRESS_TYPE_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
  note: option.description,
}))

/** The EVM chains an address is read on: each one ticked or not. */
function Chains({
  chosen,
  onChange,
}: {
  chosen: readonly CryptoChain[]
  onChange: (chains: CryptoChain[]) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {EVM_CHAINS.map((chain) => {
        const on = chosen.includes(chain)
        return (
          <Press
            key={chain}
            sink={0.96}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={CRYPTO_CHAIN_LABELS[chain]}
            onPress={() => {
              haptic.choice()
              onChange(
                on
                  ? chosen.filter((other) => other !== chain)
                  : EVM_CHAINS.filter(
                      (other) => other === chain || chosen.includes(other),
                    ),
              )
            }}
            style={{
              minHeight: 44,
              gap: 6,
              borderRadius: 22,
              paddingHorizontal: 14,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: on ? theme.primary : theme.card,
            }}
          >
            {on && <Check size={16} color={theme.onPrimary} />}
            <T
              size={16}
              weight={500}
              color={on ? theme.onPrimary : theme.foreground}
            >
              {CRYPTO_CHAIN_LABELS[chain]}
            </T>
          </Press>
        )
      })}
    </View>
  )
}

/** « Où trouver ma clé ? »: where the chosen wallet shows its public keys. */
function KeyHelp({ provider }: { provider?: string }) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const steps = WALLET_KEY_HELP[provider ?? ''] ?? WALLET_KEY_HELP.default
  return (
    <View style={{ gap: 6, paddingHorizontal: 6 }}>
      <TextLink
        label="Où trouver ma clé ?"
        onPress={() => setOpen((before) => !before)}
      />
      {open &&
        steps.map((step) => (
          <T key={step} size={15.5} color={theme.muted}>
            {step}
          </T>
        ))}
    </View>
  )
}

/**
 * One public key being typed (#294): the key, checked as it is typed (a
 * private key or a recovery phrase is refused before anything is sent),
 * then what it reads: an xpub's address type, an address's chains, and a
 * name of its own.
 */
export function KeyFields({
  name = 'Clé publique',
  values,
  errors,
  provider,
  autoFocus = false,
  onChange,
}: {
  name?: string
  values: WalletKeyValues
  /** The faults to show, once the page's key was pressed. */
  errors: WalletKeyErrors
  /** The wallet chosen, for « Où trouver ma clé ? ». */
  provider?: string
  autoFocus?: boolean
  onChange: (change: Partial<WalletKeyValues>) => void
}) {
  const theme = useTheme()
  const format = publicKeyFormat(values.publicKey)
  const words = bitcoinKeyWords(values.publicKey)
  // A private key or a recovery phrase is said at once, not after a press.
  const danger = format.danger ? format.error : undefined
  return (
    <View style={{ gap: 14 }}>
      <Named name={name}>
        <TextField
          icon={KeyRound}
          label="xpub…, bc1… ou 0x…"
          accessibilityLabel={name}
          value={values.publicKey}
          onChange={(publicKey) => onChange({ publicKey })}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect={false}
          error={danger ?? errors.publicKey}
        />
      </Named>
      <KeyHelp provider={provider} />
      {format.kind === 'xpub' && (
        <Named name="Type d’adresses du compte">
          <ChoiceRows
            options={XPUB_TYPE_LINES}
            value={values.addressType}
            onChange={(addressType) => onChange({ addressType })}
          />
        </Named>
      )}
      {words && (
        <T size={15.5} color={theme.muted} style={{ paddingHorizontal: 6 }}>
          {words}
        </T>
      )}
      {format.family === 'evm' && (
        <Named name="Réseaux où lire cette adresse">
          <Chains
            chosen={values.chains}
            onChange={(chains) => onChange({ chains })}
          />
          {errors.chains && (
            <T
              size={15.5}
              color={theme.destructive}
              accessibilityRole="alert"
              style={{ paddingHorizontal: 6 }}
            >
              {errors.chains}
            </T>
          )}
        </Named>
      )}
      <Named name="Nom de la clé (facultatif)">
        <TextField
          icon={Tag}
          label="ex. Compte principal"
          accessibilityLabel="Nom de la clé"
          value={values.label}
          onChange={(label) => onChange({ label })}
          maxLength={LABEL_MAX}
          error={errors.label}
        />
      </Named>
    </View>
  )
}
