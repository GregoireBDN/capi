import { categoryIconComponent, cn } from '@capi/ui'
import { PenLineIcon, TagIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
import { MATCH_TYPE_LABELS, ruleDetails, ruleUse } from '@capi/shared/rules'

interface RuleRowProps {
  rule: CategorizationRuleDto
  /** The category it files into; undefined once it is gone. */
  category: CategoryDto | undefined
  accounts: readonly AccountDto[]
  /** Transactions of the last 12 months it matches; undefined while loading. */
  matchCount: number | undefined
  onEdit: (rule: CategorizationRuleDto) => void
}

/** A rule whose category is gone, or has no colour. */
const NO_COLOR = 'var(--muted-foreground)'

/**
 * One rule (#1782, the owner's « Mot, flèche, bloc de couleur »): the word
 * looked for with how often it was used over 12 months (« Jamais » in
 * amber) on white, pointing into its category on that category's own
 * colour, pale as in the editor (« trop vif » filled): the editor's card laid on its side, with the same white point
 * (his ask, 2026-12-30). The whole row opens the editor.
 */
export function RuleRow({
  rule,
  category,
  accounts,
  matchCount,
  onEdit,
}: RuleRowProps) {
  const color = category?.color ?? NO_COLOR
  const Glyph = categoryIconComponent(category?.icon ?? null, TagIcon)
  const name = category?.name ?? 'Catégorie inconnue'
  return (
    <li>
      <button
        type="button"
        aria-label={`${MATCH_TYPE_LABELS[rule.matchType]} « ${rule.labelPattern} » → ${category?.name ?? 'catégorie inconnue'}`}
        onClick={() => onEdit(rule)}
        className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[64px] w-full items-stretch overflow-hidden text-left outline-none focus-visible:ring-[3px]"
      >
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-2.5 pr-2 pl-4">
          <span
            className={cn(
              'text-sm leading-tight font-semibold break-words max-[359px]:text-xs',
              rule.matchType === 'regex' && 'font-mono text-xs',
              !rule.enabled && 'text-muted-foreground',
            )}
          >
            {rule.labelPattern}
          </span>
          <RuleFacts
            rule={rule}
            archived={Boolean(category?.archivedAt)}
            accounts={accounts}
            matchCount={matchCount}
          />
        </span>
        <span
          style={{ '--fill': color } as CSSProperties}
          className={cn(
            'flat-fill relative flex w-[46%] shrink-0 items-center gap-[6px] py-1.5 pr-[8px] pl-[19px] text-[0.7rem] leading-tight font-semibold tracking-tight',
            !rule.enabled && 'text-muted-foreground',
          )}
        >
          <span
            aria-hidden
            className="bg-card absolute top-1/2 left-0 h-[22px] w-[11px] -translate-y-1/2 [clip-path:polygon(0_0,100%_50%,0_100%)]"
          />
          <Glyph
            aria-hidden
            style={{
              color: `color-mix(in oklab, ${color} 80%, var(--foreground))`,
            }}
            className="size-[16px] shrink-0 max-[359px]:hidden"
          />
          <span className="min-w-0 break-words hyphens-auto">{name}</span>
        </span>
      </button>
    </li>
  )
}

/** How often it was used, then its renaming (✎) and rarer facts, one line. */
function RuleFacts({
  rule,
  archived,
  accounts,
  matchCount,
}: {
  rule: CategorizationRuleDto
  archived: boolean
  accounts: readonly AccountDto[]
  matchCount: number | undefined
}) {
  const details = [
    ...ruleDetails(rule, accounts),
    ...(archived ? ['catégorie archivée'] : []),
  ]
  return (
    <span className="text-muted-foreground block truncate text-xs">
      {matchCount !== undefined && (
        <>
          <span
            aria-hidden
            className={cn(
              matchCount === 0 && 'text-warning-foreground font-medium',
            )}
          >
            {ruleUse(matchCount)}
          </span>
          <span className="sr-only">
            {matchCount === 0
              ? 'Aucune opération'
              : plural(matchCount, 'opération', 'opérations')}
          </span>
        </>
      )}
      {rule.merchant && (
        <>
          {matchCount !== undefined && ' · '}
          <PenLineIcon
            aria-hidden
            className="mr-1 inline size-3 align-[-1px]"
          />
          <span className="sr-only">renommé </span>
          {rule.merchant}
        </>
      )}
      {details.length > 0 &&
        `${matchCount !== undefined || rule.merchant ? ' · ' : ''}${details.join(' · ')}`}
    </span>
  )
}
