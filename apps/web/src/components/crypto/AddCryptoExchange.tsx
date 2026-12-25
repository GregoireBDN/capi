import { ChoiceTiles } from '@capi/ui'
import { Building2Icon, PencilLineIcon } from 'lucide-react'
import type { CryptoImportDto, PortfolioAccountDto } from '#/api/types.gen'
import { FileDropzone } from '#/components/import'
import { ErrorAlert } from './AddCryptoParts'
import { IMPORTABLE, SOURCE_COLORS } from './add-crypto-steps'
import type { ExchangeTarget } from './add-crypto-steps'
import { Preview } from './ExchangeImportSheet'
import type { Asset } from './HoldingEditor'
import { CRYPTO_EXCHANGE_PROVIDER_LABELS } from './sources'

/** The « Une autre plateforme » row. */
const OTHER = 'other'

/** « Quelle plateforme ? »: one followed already, a new one, or another. */
export function ExchangeProviderBody({
  exchanges,
  exchange,
  otherPlatform,
  onPick,
  onOther,
}: {
  exchanges: readonly PortfolioAccountDto[]
  exchange?: ExchangeTarget
  otherPlatform: boolean
  onPick: (target: ExchangeTarget) => void
  onOther: () => void
}) {
  const followed = exchanges.length > 0
  const chosen = otherPlatform
    ? OTHER
    : exchange?.kind === 'existing'
      ? `existing:${exchange.accountId}`
      : exchange?.kind === 'new'
        ? `new:${exchange.provider}`
        : null
  return (
    <div className="space-y-4">
      {followed && (
        <section className="space-y-2">
          <h4 className="text-muted-foreground text-sm font-medium">
            Déjà suivies
          </h4>
          <ChoiceTiles
            aria-label="Déjà suivies"
            layout="cards"
            advance
            options={exchanges.map((account) => ({
              value: `existing:${account.accountId}`,
              label: account.name,
              description: 'Importer un nouvel export',
              icon: <Building2Icon />,
              color: SOURCE_COLORS.exchange,
            }))}
            value={chosen}
            onValueChange={(value) => {
              const account = exchanges.find(
                (row) => `existing:${row.accountId}` === value,
              )!
              onPick({
                kind: 'existing',
                accountId: account.accountId,
                name: account.name,
              })
            }}
          />
        </section>
      )}
      <section className="space-y-2">
        {followed && (
          <h4 className="text-muted-foreground text-sm font-medium">
            Nouvelle plateforme
          </h4>
        )}
        <ChoiceTiles
          aria-label="Nouvelle plateforme"
          layout="cards"
          advance
          options={[
            ...IMPORTABLE.map((provider) => ({
              value: `new:${provider}`,
              label: CRYPTO_EXCHANGE_PROVIDER_LABELS[provider],
              icon: <Building2Icon />,
              color: SOURCE_COLORS.exchange,
            })),
            {
              value: OTHER,
              label: 'Une autre plateforme',
              description: 'Saisie à la main',
              icon: <PencilLineIcon />,
              color: SOURCE_COLORS.manual,
            },
          ]}
          value={chosen}
          onValueChange={(value) => {
            if (value === OTHER) onOther()
            else
              onPick({
                kind: 'new',
                provider: IMPORTABLE.find(
                  (provider) => `new:${provider}` === value,
                )!,
              })
          }}
        />
      </section>
    </div>
  )
}

/** The platform's export, read on the server. */
export function ExchangeFileBody({
  exchangeName,
  error,
  busy,
  onFile,
}: {
  exchangeName: string
  error?: string
  busy: boolean
  onFile: (file: File) => void
}) {
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Exportez l’historique « Transactions » de {exchangeName} au format CSV,
        puis choisissez le fichier : les avoirs sont calculés à partir de ses
        lignes.
      </p>
      <ErrorAlert message={error} />
      <FileDropzone
        onFile={onFile}
        busy={busy}
        hint="Fichier .csv, 5 Mo maximum"
      />
    </div>
  )
}

/** What the export brings, and the assets to name. */
export function ExchangeSummaryBody({
  detail,
  error,
  choices,
  onChoices,
}: {
  detail: CryptoImportDto
  error?: string
  choices: Record<string, Asset>
  onChoices: (
    change: (current: Record<string, Asset>) => Record<string, Asset>,
  ) => void
}) {
  return (
    <div className="space-y-4">
      <ErrorAlert message={error} />
      <Preview
        detail={detail}
        choices={choices}
        onChoose={(ticker, choice) =>
          onChoices((current) => {
            const next = { ...current }
            if (choice) next[ticker] = choice
            else delete next[ticker]
            return next
          })
        }
      />
    </div>
  )
}
