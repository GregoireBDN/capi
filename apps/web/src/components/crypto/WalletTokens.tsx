import {
  Alert,
  AlertTitle,
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CoinsIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { CryptoChain, WalletTokenDto } from '#/api/types.gen'
import { ApiRequestError } from '#/lib/queries'
import { holdingErrorMessage } from './errors'
import { AssetPicker } from './HoldingEditor'
import {
  addWalletToken,
  cryptoKeys,
  removeWalletToken,
  walletTokensQuery,
} from './queries'
import { CRYPTO_CHAIN_LABELS, EVM_CHAINS } from './sources'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'

function tokenErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) return 'Ce jeton est déjà suivi.'
    if (error.status === 503) {
      return 'La chaîne ne répond pas pour le moment : réessayez dans quelques minutes.'
    }
    if (error.status === 400) {
      const message = error.apiMessage ?? ''
      if (message.startsWith('Native'))
        return 'BTC, ETH, BNB et POL sont toujours lus : inutile de les ajouter.'
      if (/checksum/i.test(message))
        return 'Adresse mal recopiée (les majuscules ne correspondent pas) : vérifiez-la.'
      if (/Not a contract address/i.test(message))
        return 'Une adresse de contrat commence par 0x suivi de 40 caractères (0-9, a-f).'
      if (/No token contract/i.test(message))
        return 'Aucun jeton à cette adresse sur cette chaîne : vérifiez l’adresse et la chaîne.'
      if (/disabled/i.test(message))
        return 'Cette chaîne n’est pas lue par ce serveur (synchronisation désactivée).'
      return 'Ce jeton n’existe sur aucune des chaînes EVM prises en charge.'
    }
  }
  return holdingErrorMessage(error)
}

const CONTRACT_PATTERN = /^0x[0-9a-fA-F]{40}$/

/** `0xdAC17F…831ec7`. */
function maskContract(contract: string): string {
  return `${contract.slice(0, 8)}…${contract.slice(-6)}`
}

/**
 * "Ajouter un jeton": a token found by its name (read on every EVM chain of
 * the wallet where it exists), or by its contract address on one chain
 * (#269), what Etherscan shows: for a token the price service does not know.
 */
/** « Trouver le jeton » segments: both labels fit a 320px phone. */
const FIT = 'px-1.5 text-[min(0.875rem,6cqi)]'

function AddWalletTokenSheet({
  open,
  onOpenChange,
  accountId,
  chains,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** EVM chains the wallet's addresses are read on (first: the default). */
  chains: readonly CryptoChain[]
  onAdded: () => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const [mode, setMode] = useState<'name' | 'contract'>('name')
  const [contract, setContract] = useState('')
  const firstChain = chains[0] ?? 'ethereum'
  const [chain, setChain] = useState<CryptoChain>(firstChain)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!open) return
    setMode('name')
    setContract('')
    setChain(firstChain)
    setSubmitted(false)
  }, [open, firstChain])

  const add = useMutation({
    mutationFn: (
      body:
        | { kind: 'name'; asset: { id: string; symbol: string; name: string } }
        | { kind: 'contract'; contract: string; chain: CryptoChain },
    ) =>
      addWalletToken(
        accountId,
        body.kind === 'name'
          ? {
              assetId: body.asset.id,
              symbol: body.asset.symbol,
              name: body.asset.name,
            }
          : { contract: body.contract, chain: body.chain },
      ),
    onSuccess: async (token) => {
      toast.success(`${token.symbol} sera lu à la prochaine actualisation`)
      onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: cryptoKeys.walletTokens(accountId),
      })
      onAdded()
    },
    onError: (error) => toast.error(tokenErrorMessage(error)),
  })

  const trimmed = contract.trim()
  const contractError =
    trimmed === ''
      ? 'Collez l’adresse du contrat du jeton.'
      : CONTRACT_PATTERN.test(trimmed)
        ? undefined
        : 'Une adresse de contrat commence par 0x suivi de 40 caractères (0-9, a-f).'
  // The chains the wallet's addresses are read on: a token elsewhere would
  // never be read.
  const chainOptions = chains.length > 0 ? chains : EVM_CHAINS

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : undefined}
      >
        <EditorHeader
          className="pb-0"
          title="Ajouter un jeton"
          description="ETH, BNB et POL sont toujours lus. Ajoutez les jetons ERC-20 / BEP-20 de vos adresses."
          action={
            mode === 'contract'
              ? {
                  type: 'submit',
                  form: `${id}-token-form`,
                  label: 'Ajouter le jeton',
                  loading: add.isPending,
                }
              : undefined
          }
        />
        <SheetScroll className="space-y-4 px-4 pb-6">
          {/* Both labels on a 320px phone: sized on the row's width. */}
          <div className="@container">
            <SegmentedControl
              fullWidth
              aria-label="Trouver le jeton"
              value={mode}
              onValueChange={setMode}
            >
              <SegmentedControlItem value="name" className={FIT}>
                Par son nom
              </SegmentedControlItem>
              <SegmentedControlItem value="contract" className={FIT}>
                Par son adresse
              </SegmentedControlItem>
            </SegmentedControl>
          </div>
          {mode === 'name' ? (
            <div className="space-y-2">
              <label htmlFor={id} className="text-sm font-medium">
                Jeton
              </label>
              <AssetPicker
                id={id}
                invalid={false}
                onPick={(asset) => {
                  if (!add.isPending) add.mutate({ kind: 'name', asset })
                }}
              />
              <p className="text-muted-foreground text-xs">
                Introuvable, ou plusieurs jetons du même nom ? Ajoutez-le par
                l’adresse de son contrat.
              </p>
            </div>
          ) : (
            <form
              id={`${id}-token-form`}
              noValidate
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                setSubmitted(true)
                if (!contractError) {
                  add.mutate({ kind: 'contract', contract: trimmed, chain })
                }
              }}
            >
              <Field data-invalid={submitted && !!contractError}>
                <FieldLabel htmlFor={`${id}-contract`}>
                  Adresse du contrat
                </FieldLabel>
                <Input
                  id={`${id}-contract`}
                  value={contract}
                  onChange={(event) => setContract(event.target.value)}
                  placeholder="0x…"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="font-mono"
                  aria-invalid={submitted && !!contractError}
                />
                {submitted && contractError && (
                  <FieldError>{contractError}</FieldError>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-chain`}>Chaîne</FieldLabel>
                <NativeSelect
                  id={`${id}-chain`}
                  value={chain}
                  onChange={(event) =>
                    setChain(event.target.value as CryptoChain)
                  }
                >
                  {chainOptions.map((option) => (
                    <NativeSelectOption key={option} value={option}>
                      {CRYPTO_CHAIN_LABELS[option]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <p className="text-muted-foreground text-xs">
                L’adresse affichée par Etherscan (ou l’explorateur de la chaîne)
                sur la page du jeton. Seule cette adresse est envoyée à la
                chaîne pour lire son symbole et ses décimales.
              </p>
            </form>
          )}
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}

export function WalletTokenList({
  accountId,
  writable,
  chains,
  onChanged,
}: {
  accountId: string
  writable: boolean
  /** EVM chains the wallet's addresses are read on. */
  chains: readonly CryptoChain[]
  onChanged: () => void
}) {
  const queryClient = useQueryClient()
  const tokens = useQuery(walletTokensQuery(accountId))
  const [adding, setAdding] = useState(false)

  const remove = useMutation({
    mutationFn: (token: WalletTokenDto) =>
      removeWalletToken(accountId, token.id),
    onSuccess: async (_, token) => {
      toast.success(`${token.symbol} n’est plus lu`)
      await queryClient.invalidateQueries({
        queryKey: cryptoKeys.walletTokens(accountId),
      })
      onChanged()
    },
    onError: (error) => toast.error(tokenErrorMessage(error)),
  })

  if (tokens.isPending) {
    return <Skeleton className="h-10 w-full" aria-label="Chargement" />
  }
  if (tokens.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Impossible de charger les jetons.</AlertTitle>
      </Alert>
    )
  }
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Jetons</p>
      <p className="text-muted-foreground text-sm">
        ETH, BNB et POL sont toujours lus. Ajoutez les jetons ERC-20 / BEP-20 de
        vos adresses.
      </p>
      {tokens.data.length > 0 && (
        <ul className="space-y-1" aria-label="Jetons lus">
          {tokens.data.map((token) => (
            <li
              key={token.id}
              className="flex min-h-11 items-center gap-3 py-1 text-sm"
            >
              <CoinsIcon
                aria-hidden
                className="text-muted-foreground size-4 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  <span className="font-medium">{token.symbol}</span>
                  {token.name !== token.symbol && (
                    <span className="text-muted-foreground"> {token.name}</span>
                  )}
                </p>
                {(token.contract || !token.priced) && (
                  <p className="text-muted-foreground truncate text-xs">
                    {[
                      token.chain && CRYPTO_CHAIN_LABELS[token.chain],
                      token.contract && maskContract(token.contract),
                      !token.priced && 'sans cours',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
              {writable && (
                <Button
                  size="sm"
                  iconOnly
                  variant="secondary"
                  ghost
                  aria-label={`Ne plus lire ${token.symbol}`}
                  loading={remove.isPending && remove.variables.id === token.id}
                  onClick={() => remove.mutate(token)}
                >
                  <Trash2Icon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {writable && (
        <>
          <Button
            className="w-full"
            outline
            variant="secondary"
            iconStart={<PlusIcon />}
            onClick={() => setAdding(true)}
          >
            Ajouter un jeton
          </Button>
          <AddWalletTokenSheet
            open={adding}
            onOpenChange={setAdding}
            accountId={accountId}
            chains={chains}
            onAdded={onChanged}
          />
        </>
      )}
    </div>
  )
}
