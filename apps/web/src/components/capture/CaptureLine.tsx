import { Button, CategoryIcon, IconDisc, cn } from '@capi/ui'
import {
  CameraIcon,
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
 * card, the amount; under it the categories that file it in one tap, as
 * their icons (the one a rule already gave it ringed, then the most used),
 * « … » for every other one, and the bin for a wrong line.
 */
export function CaptureLine({
  line,
  discs,
  year,
  busy,
  onFile,
  onMore,
  onDelete,
}: {
  line: CaptureInboxLineDto
  discs: readonly CategoryDto[]
  /** The current year: its days are written without it. */
  year: string
  busy: boolean
  onFile: (category: CategoryDto) => void
  onMore: () => void
  onDelete: () => void
}) {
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
        aria-label={`Classer ${line.merchant}`}
        className="flex min-w-0 items-center gap-2 pl-1"
      >
        {discs.map((category, index) => {
          const ruled = category.id === line.categoryId
          return (
            <button
              key={category.id}
              type="button"
              disabled={busy}
              aria-label={ruled ? `${category.name} (règle)` : category.name}
              title={category.name}
              onClick={() => onFile(category)}
              className={cn(
                DISC,
                ruled && 'ring-primary ring-offset-card ring-2 ring-offset-2',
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
    </li>
  )
}
