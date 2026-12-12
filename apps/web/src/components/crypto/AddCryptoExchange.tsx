import { Building2Icon, PencilLineIcon } from 'lucide-react'
import type { CryptoImportDto, PortfolioAccountDto } from '#/api/types.gen'
import { FileDropzone } from '#/components/import'
import { ChoiceTile, ErrorAlert } from './AddCryptoParts'
import { IMPORTABLE } from './add-crypto-steps'
import type { ExchangeTarget } from './add-crypto-steps'
import { Preview } from './ExchangeImportSheet'
import type { Asset } from './HoldingEditor'
import { CRYPTO_EXCHANGE_PROVIDER_LABELS } from './sources'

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
  return (
    <div className="space-y-4">
      {followed && (
        <section className="space-y-2">
          <h4 className="text-muted-foreground text-sm font-medium">
            Déjà suivies
          </h4>
          <ul className="space-y-2">
            {exchanges.map((account) => (
              <ChoiceTile
                key={account.accountId}
                icon={<Building2Icon />}
                label={account.name}
                description="Importer un nouvel export"
                selected={
                  !otherPlatform &&
                  exchange?.kind === 'existing' &&
                  exchange.accountId === account.accountId
                }
                onSelect={() =>
                  onPick({
                    kind: 'existing',
                    accountId: account.accountId,
                    name: account.name,
                  })
                }
              />
            ))}
          </ul>
        </section>
      )}
      <section className="space-y-2">
        {followed && (
          <h4 className="text-muted-foreground text-sm font-medium">
            Nouvelle plateforme
          </h4>
        )}
        <ul className="space-y-2">
          {IMPORTABLE.map((provider) => (
            <ChoiceTile
              key={provider}
              icon={<Building2Icon />}
              label={CRYPTO_EXCHANGE_PROVIDER_LABELS[provider]}
              selected={
                !otherPlatform &&
                exchange?.kind === 'new' &&
                exchange.provider === provider
              }
              onSelect={() => onPick({ kind: 'new', provider })}
            />
          ))}
          <ChoiceTile
            icon={<PencilLineIcon />}
            label="Une autre plateforme"
            description="Ses exports ne sont pas lus : saisissez ce que vous y détenez."
            selected={otherPlatform}
            onSelect={onOther}
          />
        </ul>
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
