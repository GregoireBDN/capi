import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from '@capi/ui/lib/utils'
import { PRIVACY_DETAIL } from '@capi/shared/privacy'
import { ChevronDownIcon } from 'lucide-react'
import { EnvironmentBadge } from '#/components/app-shell'
import { CapiWordmark } from '#/components/brand'
import { SettingsTile } from '#/components/settings'
import { SectionTitle } from '#/components/shared'
import { useAppEnvironment } from '#/lib/app-environment'
import { ROUTES } from '#/lib/routes'
import { LEGAL_UPDATED_ON } from './controller'
import type { LegalBlock, LegalItem, LegalSection } from './legal-text'

function Item({ item }: { item: LegalItem }) {
  if (typeof item === 'string') return item
  return (
    <>
      <strong className="text-foreground font-semibold">{item.lead}</strong>{' '}
      {item.text}
    </>
  )
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <p className="text-pretty">{block}</p>
  if ('list' in block)
    return (
      <ul className="space-y-3">
        {block.list.map((item) => (
          <li
            key={typeof item === 'string' ? item : item.lead}
            className="before:bg-primary relative pl-4 text-pretty before:absolute before:top-[0.55em] before:left-0 before:size-[7px] before:rounded-full"
          >
            <Item item={item} />
          </li>
        ))}
      </ul>
    )
  return (
    <p>
      <a
        href={block.href}
        className="text-primary touch-hitbox relative font-medium break-words underline-offset-2 hover:underline"
      >
        {block.link}
      </a>
    </p>
  )
}

/** One question, folded: its icon and title, its answer opens in place. */
function Section({ section }: { section: LegalSection }) {
  return (
    <details id={section.id} className="group">
      <summary className="focus-visible:ring-ring/50 rounded-card flex min-h-[58px] cursor-pointer list-none items-center gap-3 px-3 py-2 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <SettingsTile glyph={section.glyph} tone={section.tone} />
        <span className="min-w-0 flex-1 leading-snug">{section.title}</span>
        <ChevronDownIcon
          aria-hidden
          className="text-muted-foreground size-[18px] shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="text-muted-foreground space-y-3 px-4 pt-1 pb-5 text-sm">
        {section.blocks.map((block, index) => (
          <Block key={index} block={block} />
        ))}
      </div>
    </details>
  )
}

const PAGES = [
  { id: 'terms', title: 'Conditions', to: ROUTES.terms },
  { id: 'privacy', title: 'Confidentialité', to: ROUTES.privacyPolicy },
] as const

/** From one page to the other: it also says which one this is. */
function PageSwitch({ page }: { page: LegalPageId }) {
  return (
    <nav
      aria-label="Pages"
      className="bg-glass-fill rounded-control grid grid-cols-2 gap-0.5 p-[3px]"
    >
      {PAGES.map(({ id, title, to }) => (
        <Link
          key={id}
          to={to}
          replace
          aria-current={id === page ? 'page' : undefined}
          className={cn(
            'text-muted-foreground hover:text-foreground focus-visible:ring-ring/85 flex min-h-[44px] items-center justify-center rounded-[calc(var(--radius-control)-3px)] text-sm font-medium outline-none focus-visible:ring-[3px]',
            id === page &&
              'bg-card text-foreground shadow-[var(--glass-shadow-sm)] dark:bg-[oklch(from_var(--card)_calc(l+0.06)_c_h)]',
          )}
        >
          {title}
        </Link>
      ))}
    </nav>
  )
}

export type LegalPageId = (typeof PAGES)[number]['id']

/**
 * A public page to read before signing up (#571): `/confidentialite` and
 * `/conditions`, redone at the owner's ask (2027-01-01). The name, small,
 * the switch between the two pages, the posters that say it in a few words,
 * then the whole text, one folded row per question.
 */
export function LegalPage({
  page,
  posters,
  sections,
}: {
  page: LegalPageId
  posters: ReactNode
  sections: readonly LegalSection[]
}) {
  const environment = useAppEnvironment()
  const title = PAGES.find(({ id }) => id === page)!.title
  return (
    <main className="mx-auto w-full max-w-[690px] flex-1 px-4 pt-4 pb-10 sm:px-6 md:pt-8">
      <header className="mb-5 space-y-4">
        <div className="flex items-center gap-2">
          <Link
            to={ROUTES.home}
            className="touch-hitbox focus-visible:ring-ring/50 relative rounded-md outline-none focus-visible:ring-[3px]"
          >
            <CapiWordmark className="h-9" />
          </Link>
          <EnvironmentBadge environment={environment} />
        </div>
        <h1 className="sr-only">{title}</h1>
        <PageSwitch page={page} />
      </header>
      {posters}
      <section className="mt-6" aria-labelledby="tout-le-detail">
        <SectionTitle id="tout-le-detail" title={PRIVACY_DETAIL} />
        <div className="card-surface rounded-card overflow-hidden py-1">
          {sections.map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </div>
      </section>
      <p className="text-muted-foreground mt-5 text-center text-xs">
        Mise à jour le {LEGAL_UPDATED_ON}
      </p>
    </main>
  )
}
