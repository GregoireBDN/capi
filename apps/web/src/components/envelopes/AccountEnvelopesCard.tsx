import { Button, cn, Skeleton, SplitBar } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftRightIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { ActionPill, AddPill, SectionTitle } from '#/components/shared'
import { withModule } from '#/lib/modules'
import { formatCents } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { CreateEnvelopeSheet } from './CreateEnvelopeSheet'
import { EnvelopeAvatar, FreeAvatar } from './EnvelopeAvatar'
import { balanceSplit } from '@capi/shared/account-envelopes'
import { envelopeColor, FREE_COLOR } from './colors'
import { MoveSheet } from './MoveSheet'
import { accountEnvelopesQuery } from './queries'
import { ReduceSheet } from './ReduceSheet'

/**
 * The balance is under its envelopes (#1531, the owner's « A · Une ligne »,
 * 2026-12-27: the sentences went): a triangle, what is missing as the
 * figure, « Réduire ». Said, never fixed by itself. As wide as the page on
 * a computer too (his word the same day).
 */
function ShortfallLine({
  cents,
  onReduce,
}: {
  cents: number
  onReduce?: () => void
}) {
  return (
    <div
      role="status"
      className="card-surface flex items-center gap-3 rounded-card p-3 pl-3.5"
    >
      <span
        aria-hidden
        className="bg-warning/25 text-warning-foreground dark:text-warning grid size-[42px] shrink-0 place-items-center rounded-full"
      >
        <TriangleAlertIcon className="size-[21px]" />
      </span>
      <p className="min-w-0 flex-1">
        <span className="text-muted-foreground block text-[14.5px] leading-[1.15]">
          Il manque
        </span>
        <span className="text-warning-foreground dark:text-warning block text-[21px] leading-[1.2] font-bold whitespace-nowrap tabular-nums">
          {formatCents(cents)}
        </span>
      </p>
      {onReduce && (
        <Button size="sm" onClick={onReduce}>
          Réduire
        </Button>
      )}
    </div>
  )
}

/**
 * An account's envelopes (#428; E, the owner 2026-12-18): a card per
 * envelope with its share of the balance, « Libre » last, « Déplacer »; the
 * warning when the balance is under its envelopes. The split key is a row
 * of « Plus d’informations » (`useSplitKeyDetail`, #1547).
 */
function AccountEnvelopesCard({
  accountId,
  writable,
}: {
  accountId: string
  writable: boolean
}) {
  const split = useQuery(accountEnvelopesQuery(accountId))
  const [moving, setMoving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [reducing, setReducing] = useState(false)

  if (split.isPending) return <Skeleton className="h-48 rounded-xl" />
  if (split.isError) return null
  const data = split.data
  const envelopes = data.envelopes
  const balance = balanceSplit(data)

  return (
    <>
      {data.shortfallCents > 0 && (
        <ShortfallLine
          cents={data.shortfallCents}
          onReduce={writable ? () => setReducing(true) : undefined}
        />
      )}

      {/* One thick bar for the whole balance, none on the rows (the owner,
          2027-01-01: « une progress bar commune », « épaisse »), then one
          card per envelope, « Libre » the last (2026-12-18: « une carte par
          élément », « Nouvelle enveloppe, c'est un bouton »). */}
      <section
        aria-labelledby={`envelopes-${accountId}`}
        className="min-w-0 space-y-1.5"
      >
        <SectionTitle
          id={`envelopes-${accountId}`}
          title="Enveloppes"
          end={
            writable && (
              <span className="flex items-center gap-2">
                {envelopes.length > 0 && (
                  <ActionPill
                    icon={<ArrowLeftRightIcon aria-hidden />}
                    label="Déplacer"
                    iconOnly
                    onClick={() => setMoving(true)}
                  />
                )}
                <AddPill
                  label="Nouvelle enveloppe"
                  onClick={() => setCreating(true)}
                />
              </span>
            )
          }
        />
        {balance && (
          <SplitBar
            label={balance.label}
            className="mb-2 h-6"
            parts={balance.parts.map(({ envelope, cents }) => ({
              key: envelope?.envelopeId ?? 'free',
              value: cents,
              color: envelope ? envelopeColor(envelope) : FREE_COLOR,
              fill: envelope ? 'solid' : 'pale',
            }))}
          />
        )}
        <ul className="space-y-2" aria-label="Répartition du solde">
          {envelopes.map((e) => (
            <li key={e.envelopeId}>
              <Link
                to={ROUTES.envelope}
                params={{ envelopeId: e.envelopeId }}
                className="card-surface focus-visible:ring-ring/50 flex min-h-16 items-center gap-3 rounded-card px-3 py-2.5 outline-none focus-visible:ring-[3px]"
              >
                {/* No disc on the narrowest phones: the name keeps its room. */}
                <EnvelopeAvatar envelope={e} className="max-[360px]:hidden" />
                <AmountLine name={e.name} cents={e.amountCents} />
              </Link>
            </li>
          ))}
          <li className="card-surface flex min-h-16 items-center gap-3 rounded-card px-3 py-2.5">
            <FreeAvatar className="max-[360px]:hidden" />
            <AmountLine name="Libre" cents={data.freeCents} />
          </li>
        </ul>
      </section>

      {writable && (
        <>
          <MoveSheet
            open={moving}
            onOpenChange={setMoving}
            accountId={accountId}
          />
          <CreateEnvelopeSheet
            open={creating}
            onOpenChange={setCreating}
            accountId={accountId}
          />
          <ReduceSheet
            open={reducing}
            onOpenChange={setReducing}
            split={data}
          />
        </>
      )}
    </>
  )
}

/** A card's name and amount on a line; the one bar is over the list. */
function AmountLine({ name, cents }: { name: string; cents: number | null }) {
  return (
    <span className="flex min-w-0 flex-1 items-baseline justify-between gap-2 text-sm">
      <span className="line-clamp-2 min-w-0 leading-tight font-medium break-normal">
        {name}
      </span>
      <span
        className={cn(
          'shrink-0 font-semibold whitespace-nowrap tabular-nums',
          cents !== null && cents < 0 && 'text-chart-delta-bad',
        )}
      >
        {cents === null ? '—' : formatCents(cents)}
      </span>
    </span>
  )
}

/** `AccountEnvelopesCard` while the envelopes module is on (#982), for the core screens. */
export const AccountEnvelopesCardIfOn = withModule(
  'envelopes',
  AccountEnvelopesCard,
)
