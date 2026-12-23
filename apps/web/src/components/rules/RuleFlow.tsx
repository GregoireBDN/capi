import { CategoryIcon, cn } from '@capi/ui'
import { ChevronRightIcon, PencilIcon, TagIcon } from 'lucide-react'
import { useId } from 'react'
import type { CSSProperties } from 'react'
import type { RuleEditor } from './use-rule-editor'

const PATTERN_MAX = 255

/**
 * The rule itself (#1254, the owner's choice): one card, the word looked
 * for on white, pointing at the category it files into, on that category's
 * own colour. Each half is edited where it stands.
 */
export function RuleFlow({
  editor,
  onPickCategory,
}: {
  editor: RuleEditor
  onPickCategory: () => void
}) {
  return (
    <div className="card-surface rounded-card overflow-hidden">
      <WordHalf editor={editor} />
      <CategoryHalf editor={editor} onPick={onPickCategory} />
    </div>
  )
}

function WordHalf({ editor }: { editor: RuleEditor }) {
  const id = useId()
  const { form, errors, change } = editor
  const regex = form.matchType === 'regex'
  return (
    <div className="focus-within:ring-ring/50 rounded-t-card relative px-4 py-3 ring-inset focus-within:ring-[3px]">
      <label htmlFor={id} className="text-muted-foreground block text-xs">
        {regex ? 'Le libellé correspond à' : 'Le libellé contient'}
      </label>
      <span className="flex items-center gap-3">
        <input
          id={id}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={PATTERN_MAX}
          placeholder={regex ? '^PRLV .*EDF' : 'UBER EATS'}
          value={form.labelPattern}
          aria-invalid={errors.labelPattern ? true : undefined}
          onChange={(event) => change({ labelPattern: event.target.value })}
          className={cn(
            'placeholder:text-muted-foreground/60 min-h-11 w-full min-w-0 flex-1 bg-transparent text-ellipsis outline-none',
            regex
              ? 'font-mono text-base'
              : 'text-xl font-bold tracking-tight max-[359px]:text-base',
          )}
        />
        <PencilIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none size-4 shrink-0"
        />
      </span>
    </div>
  )
}

function CategoryHalf({
  editor,
  onPick,
}: {
  editor: RuleEditor
  onPick: () => void
}) {
  const { category } = editor
  const color = category?.color ?? 'var(--primary)'
  return (
    <button
      type="button"
      aria-label={`Classer dans : ${category?.name ?? 'choisir une catégorie'}`}
      onClick={onPick}
      style={{ '--fill': color } as CSSProperties}
      className="flat-fill focus-visible:ring-ring/50 relative flex min-h-[4.5rem] w-full items-center gap-3 px-4 pt-5 pb-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
    >
      <span
        aria-hidden
        className="bg-card absolute top-0 left-[calc(1rem+0.5rem)] h-3 w-6 [clip-path:polygon(0_0,100%_0,50%_100%)]"
      />
      <span className="bg-card shrink-0 rounded-full">
        <CategoryIcon
          icon={category?.icon ?? null}
          color={color}
          fallback={TagIcon}
          className="size-10 rounded-full [&_svg]:size-5"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl leading-tight font-bold tracking-tight break-normal max-[359px]:text-base">
          {category?.name ?? 'Choisir une catégorie'}
        </span>
        {category?.archivedAt && (
          <span className="text-warning-foreground block text-sm">
            Catégorie archivée
          </span>
        )}
      </span>
      <ChevronRightIcon aria-hidden className="size-[18px] shrink-0" />
    </button>
  )
}
