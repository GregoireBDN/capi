import { Button, cn, Meter, Skeleton } from '@capi/ui'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftRightIcon, PencilIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { ActionPill, AddPill, SectionTitle } from '#/components/shared'
import { withModule } from '#/lib/modules'
import { formatCents } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { CreateEnvelopeSheet } from './CreateEnvelopeSheet'
import { EnvelopeAvatar, FreeAvatar, HATCHED } from './EnvelopeAvatar'
import { freeShare } from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { envelopeColor, FREE_COLOR } from './colors'
import { MoveSheet } from './MoveSheet'
import { accountEnvelopesQuery, envelopesQuery } from './queries'
import { ReduceSheet } from './ReduceSheet'
import { SplitKeySheet } from './SplitKeySheet'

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
      className="card-surface flex items-center gap-3 rounded-2xl p-3 pl-3.5"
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
 * envelope with
 * its share of the balance, « Libre » last, « Déplacer »; the warning when
 * the balance is under its envelopes; then the split key.
 */
function AccountEnvelopesCard({
  accountId,
  writable,
}: {
  accountId: string
  writable: boolean
}) {
  const split = useQuery(accountEnvelopesQuery(accountId))
  const all = useQuery(envelopesQuery())
  const [moving, setMoving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editingKey, setEditingKey] = useState(false)
  const [reducing, setReducing] = useState(false)

  if (split.isPending) return <Skeleton className="h-48 rounded-xl" />
  if (split.isError) return null
  const data = split.data
  const envelopes = data.envelopes
  const hasAny = (all.data ?? []).length > 0

  return (
    <>
      {data.shortfallCents > 0 && (
        <ShortfallLine
          cents={data.shortfallCents}
          onReduce={writable ? () => setReducing(true) : undefined}
        />
      )}

      {/* One card per envelope, « Libre » the last, each with its share
          of the balance as a bar (the owner, 2026-12-18: « une carte par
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
        <ul className="space-y-2" aria-label="Répartition du solde">
          {envelopes.map((e) => (
            <li key={e.envelopeId}>
              <Link
                to={ROUTES.envelope}
                params={{ envelopeId: e.envelopeId }}
                className="card-surface focus-visible:ring-ring/50 flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2.5 outline-none focus-visible:ring-[3px]"
              >
                {/* No disc on the narrowest phones: the name keeps its room. */}
                <EnvelopeAvatar envelope={e} className="max-[360px]:hidden" />
                <ShareLine
                  name={e.name}
                  cents={e.amountCents}
                  share={e.shareOfBalance}
                  color={envelopeColor(e)}
                />
              </Link>
            </li>
          ))}
          <li className="card-surface flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2.5">
            <span
              aria-hidden
              className="size-9 shrink-0 rounded-full border max-[360px]:hidden"
              style={{ background: HATCHED }}
            />
            <ShareLine
              name="Libre"
              cents={data.freeCents}
              share={envelopes.length > 0 ? freeShare(data) : null}
              color={FREE_COLOR}
            />
          </li>
        </ul>
      </section>

      {hasAny && (
        <section
          aria-labelledby={`key-${accountId}`}
          className="min-w-0 space-y-1.5"
        >
          <SectionTitle
            id={`key-${accountId}`}
            title="Clé de répartition"
            end={
              writable && (
                <ActionPill
                  icon={<PencilIcon aria-hidden />}
                  label="Modifier"
                  onClick={() => setEditingKey(true)}
                />
              )
            }
          />
          <ul className="space-y-2" aria-label="Clé de répartition">
            {data.splitKey.map((k) => {
              const envelope = (all.data ?? []).find(
                (e) => e.id === k.envelopeId,
              )
              if (!envelope) return null
              return (
                <KeyRow
                  key={k.envelopeId}
                  avatar={<EnvelopeAvatar envelope={envelope} />}
                  name={envelope.name}
                  basisPoints={k.basisPoints}
                />
              )
            })}
            <KeyRow
              avatar={<FreeAvatar />}
              name="Libre"
              basisPoints={data.freeBasisPoints}
            />
          </ul>
        </section>
      )}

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
          <SplitKeySheet
            open={editingKey}
            onOpenChange={setEditingKey}
            split={data}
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

/** A card's name, its share of the balance as a bar, its amount. */
function ShareLine({
  name,
  cents,
  share,
  color,
}: {
  name: string
  cents: number | null
  /** In basis points; no bar without it. */
  share: number | null
  color: string
}) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 leading-tight font-medium break-normal">
          {name}
        </span>
        {share !== null && (
          <Meter
            label={`${name} : part du solde`}
            valueText={formatBasisPoints(share)}
            value={share}
            max={10000}
            track="glass"
            color={color}
            className="mt-1.5"
          />
        )}
      </span>
      <span
        className={cn(
          'shrink-0 font-semibold whitespace-nowrap tabular-nums',
          cents !== null && cents < 0 && 'text-chart-delta-bad',
        )}
      >
        {cents === null ? '—' : formatCents(cents)}
      </span>
    </>
  )
}

/** A line of the split key, a card of its own. */
function KeyRow({
  avatar,
  name,
  basisPoints,
}: {
  avatar: ReactNode
  name: string
  basisPoints: number
}) {
  return (
    <li className="card-surface flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2">
      {avatar}
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      <span className="font-semibold tabular-nums">
        {formatBasisPoints(basisPoints)}
      </span>
    </li>
  )
}

/** `AccountEnvelopesCard` while the envelopes module is on (#982), for the core screens. */
export const AccountEnvelopesCardIfOn = withModule(
  'envelopes',
  AccountEnvelopesCard,
)
