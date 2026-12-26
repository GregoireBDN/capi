import { Button, Card } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { DownloadIcon } from 'lucide-react'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import { ROUTES } from '#/lib/routes'
import { LastRead } from './BankCard'
import { BankTile } from './parts'
import { useBankUpdate } from './use-bank-update'

/**
 * A connected bank on the dashboard (#1478, the owner's « Carte banque »
 * with an « Importer » key): its logo, the last day read, and one key that
 * reads every account it feeds. The bank itself opens Relevés.
 */
export function BankImportCard({
  connection,
  today,
  onReads,
}: {
  connection: BankConnectionDto
  today: string
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const update = useBankUpdate(onReads)
  return (
    <Card className="flex-row flex-wrap items-center gap-3 px-4 py-3">
      <Link
        to={ROUTES.import}
        aria-label={`${connection.bankName}, voir les relevés`}
        className="focus-visible:ring-ring/50 rounded-control -m-1 flex min-h-11 min-w-0 flex-1 items-center gap-3 p-1 text-inherit no-underline outline-none focus-visible:ring-[3px]"
      >
        <BankTile name={connection.bankName} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {connection.bankName}
          </span>
          <LastRead connection={connection} today={today} />
        </span>
      </Link>
      {/* Under 360px the key goes below the bank, as wide as the card. */}
      <Button
        className="shrink-0 max-[360px]:basis-full"
        iconStart={<DownloadIcon aria-hidden />}
        loading={update.isPending}
        onClick={() => update.mutate({ connection })}
      >
        Importer
      </Button>
    </Card>
  )
}
