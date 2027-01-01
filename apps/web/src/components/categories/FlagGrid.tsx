import { cn, SearchField } from '@capi/ui'
import { useState } from 'react'
import {
  FLAG_NAMES,
  FLAG_SEARCH,
  flagIcon,
  flagSections,
} from '@capi/shared/flags'
import type { FlagIconKey } from '@capi/shared/flags'
import { Flag } from './flag-icon'

/**
 * Every flag in the page, beside `IconPicker`'s icons, for « Nouvelle
 * enveloppe »: a search, the usual countries, then all of them.
 */
export function FlagGrid({
  value,
  onChange,
}: {
  value: string
  onChange: (icon: FlagIconKey) => void
}) {
  const [query, setQuery] = useState('')
  const sections = flagSections(query).filter(({ codes }) => codes.length > 0)
  return (
    <div className="space-y-4">
      <SearchField
        aria-label={FLAG_SEARCH.label}
        placeholder={FLAG_SEARCH.label}
        autoComplete="off"
        value={query}
        onValueChange={setQuery}
      />
      {sections.map(({ title, codes }) => (
        <section key={title} className="space-y-2.5">
          <h3 className="text-primary px-1 text-xs font-bold tracking-wide uppercase">
            {title}
          </h3>
          <div
            role="radiogroup"
            aria-label={title}
            className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-x-1 gap-y-3"
          >
            {codes.map((code) => {
              const icon = flagIcon(code)
              const selected = icon === value
              return (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={FLAG_NAMES[code]}
                  title={FLAG_NAMES[code]}
                  onClick={() => onChange(icon)}
                  className={cn(
                    'focus-visible:ring-ring/50 mx-auto my-[2px] size-[40px] rounded-full outline-none focus-visible:ring-[3px]',
                    'touch-hitbox',
                    selected &&
                      'ring-primary ring-offset-card ring-[2.5px] ring-offset-[3px]',
                  )}
                >
                  <Flag code={code} />
                </button>
              )
            })}
          </div>
        </section>
      ))}
      {sections.length === 0 && (
        <p className="text-muted-foreground px-1 text-sm">
          {FLAG_SEARCH.empty} pour « {query.trim()} ».
        </p>
      )}
    </div>
  )
}
