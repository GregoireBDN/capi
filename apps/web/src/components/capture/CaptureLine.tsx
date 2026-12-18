import { Button, CategoryIcon, IconDisc, cn } from '@capi/ui'
import {
  CameraIcon,
  CheckIcon,
  EllipsisIcon,
  ImageIcon,
  MicIcon,
  SmartphoneNfcIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type {
  CaptureInboxLineDto,
  CaptureSource,
  CategoryDto,
} from '#/api/types.gen'
import { Amount } from '#/components/transactions'
import { formatShortDay } from '#/lib/period'
import { foreignAmount, SOURCE_LABELS } from './capture-view'

const SOURCE_ICONS: Record<CaptureSource, LucideIcon> = {
  apple_pay: SmartphoneNfcIcon,
  dictation: MicIcon,
  screenshot: ImageIcon,
  photo: CameraIcon,
  claude: SparklesIcon,
}

/** A category disc: one tap files the line (44px target on touch). */
const DISC =
  'touch-hitbox relative grid shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50'

/**
 * One payment captured on the phone (#1017), the owner's « C · Pastilles »:
 * its own card with where it came from (the disc), the merchant, the day and
 * card, the amount. Two steps under it (the owner found one tap unclear,
 * 2026-12-18): pick a category among the icons (the rule's, ringed to
 * start with, then the most used; « … » for every other), its name shows
 * beside « Valider », which files the line. The bin deletes a wrong one.
 */
export function CaptureLine({
  line,
  discs,
  chosen,
  year,
  busy,
  onChoose,
  onConfirm,
  onMore,
  onDelete,
}: {
  line: CaptureInboxLineDto
  discs: readonly CategoryDto[]
  /** The category picked so far (the rule's to start with), if any. */
  chosen: CategoryDto | null
  /** The current year: its days are written without it. */
  year: string
  busy: boolean
  onChoose: (category: CategoryDto) => void
  /** « Valider »: files the line in `chosen`. */
  onConfirm: (category: CategoryDto) => void
  onMore: () => void
  onDelete: () => void
}) {
  // The chosen one stays among the discs, even when « … » found it.
  const shownDiscs =
    chosen && !discs.some((category) => category.id === chosen.id)
      ? [chosen, ...discs.slice(0, -1)]
      : discs
  const Icon = SOURCE_ICONS[line.source]
  const foreign = foreignAmount(line)
  const sub = [formatShortDay(line.day, year), line.card]
    .filter(Boolean)
    .join(' · ')
  return (
    <li
      aria-label={line.merchant}
      className="glass-card rounded-card @container space-y-2 p-3"
    >
      <div className="flex min-w-0 items-center gap-3">
        <IconDisc
          color="var(--primary)"
          tone="tint"
          size="lg"
          label={SOURCE_LABELS[line.source]}
        >
          <Icon />
        </IconDisc>
        <span className="block min-w-0 flex-1">
          <span className="block truncate font-medium">{line.merchant}</span>
          <span className="text-muted-foreground block truncate text-xs">
            {sub}
          </span>
        </span>
        <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
          {foreign ?? <Amount cents={line.amountCents} />}
        </span>
      </div>
      <div
        role="group"
        aria-label={`Catégorie de ${line.merchant}`}
        className="flex min-w-0 items-center gap-2 pl-1"
      >
        {shownDiscs.map((category, index) => {
          const picked = category.id === chosen?.id
          return (
            <button
              key={category.id}
              type="button"
              disabled={busy}
              aria-label={category.name}
              aria-pressed={picked}
              title={category.name}
              onClick={() => onChoose(category)}
              className={cn(
                DISC,
                picked && 'ring-primary ring-offset-card ring-2 ring-offset-2',
                // A 320px phone keeps three, so the bin stays in view.
                index >= 3 && '@max-[300px]:hidden',
              )}
            >
              <CategoryIcon icon={category.icon} color={category.color} />
            </button>
          )
        })}
        <button
          type="button"
          disabled={busy}
          aria-label="Autre catégorie"
          title="Autre catégorie"
          onClick={onMore}
          className={cn(DISC, 'bg-muted/70 hover:bg-muted size-7')}
        >
          <EllipsisIcon className="size-[0.9rem]" />
        </button>
        <span className="flex-1" />
        <Button
          type="button"
          variant="secondary"
          ghost
          iconOnly
          size="sm"
          disabled={busy}
          aria-label={`Supprimer ${line.merchant}`}
          onClick={onDelete}
        >
          <Trash2Icon />
        </Button>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          {chosen ? (
            <>
              <CategoryIcon icon={chosen.icon} color={chosen.color} size="sm" />
              <span className="truncate font-medium">{chosen.name}</span>
            </>
          ) : (
            <span className="text-muted-foreground truncate">
              Choisir une catégorie
            </span>
          )}
        </span>
        <Button
          type="button"
          size="sm"
          iconStart={<CheckIcon />}
          disabled={busy || !chosen}
          onClick={() => chosen && onConfirm(chosen)}
        >
          Valider
        </Button>
      </div>
    </li>
  )
}
