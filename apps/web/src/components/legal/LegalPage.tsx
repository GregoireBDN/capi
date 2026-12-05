import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'
import { AuthFrame } from '#/components/auth/AuthFrame'
import { ROUTES } from '#/lib/routes'
import { LEGAL_UPDATED_ON } from './controller'
import type { LegalBlock, LegalSection } from './legal-text'

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <p className="text-pretty">{block}</p>
  if ('list' in block)
    return (
      <ul className="list-disc space-y-1.5 pl-5">
        {block.list.map((item) => (
          <li key={item} className="text-pretty">
            {item}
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

/** One question, folded: the titles read as a list, each opens in place. */
function Section({ section }: { section: LegalSection }) {
  return (
    <details id={section.id} className="group">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{section.title}</span>
        <ChevronDownIcon
          aria-hidden
          className="text-muted-foreground size-[18px] shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="text-muted-foreground space-y-2.5 px-4 pb-4 text-sm">
        {section.blocks.map((block, index) => (
          <Block key={index} block={block} />
        ))}
      </div>
    </details>
  )
}

/**
 * A public page to read before signing up (#571): `/confidentialite` and
 * `/conditions`. The signed-out frame, wider; an optional summary first, then
 * one folded row per question, then the other page.
 */
export function LegalPage({
  title,
  summary,
  sections,
  other,
}: {
  title: string
  summary?: ReactNode
  sections: readonly LegalSection[]
  other: 'privacy' | 'terms'
}) {
  return (
    <AuthFrame wide>
      <div className="w-full space-y-4">
        <header className="space-y-0.5 text-center">
          <h1 className="font-heading text-xl font-semibold tracking-tight text-balance">
            {title}
          </h1>
          <p className="text-muted-foreground text-xs">
            Mise à jour le {LEGAL_UPDATED_ON}
          </p>
        </header>
        {summary}
        <div className="glass-card rounded-card overflow-hidden py-1">
          {sections.map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </div>
        <nav className="text-muted-foreground flex justify-center gap-6 text-sm">
          <Link
            to={other === 'privacy' ? ROUTES.privacyPolicy : ROUTES.terms}
            className="hover:text-foreground touch-hitbox relative font-medium"
          >
            {other === 'privacy' ? 'Confidentialité' : 'Conditions'}
          </Link>
          <Link
            to={ROUTES.home}
            className="hover:text-foreground touch-hitbox relative font-medium"
          >
            Capi
          </Link>
        </nav>
      </div>
    </AuthFrame>
  )
}
