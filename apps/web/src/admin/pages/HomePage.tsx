import { baseOf, journeyOf, readingOf } from '@capi/shared/usage-reading'
import type { Reading } from '@capi/shared/usage-reading'
import { useNavigate } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BlockRows } from '../charts/BlockRows'
import { Came } from '../charts/Came'
import { longDay } from '../charts/days'
import { StepLines } from '../charts/StepLines'
import { TimeTogether } from '../charts/TimeTogether'
import { useFigures } from '../figures'
import type { Figures } from '../figures'
import { ADMIN_PAGES, ADMIN_PATHS } from '../paths'
import { AdminLink } from '../shell/AdminLink'
import { Page, ReadingPanel, Section } from './parts'
import { WithFigures } from './WithFigures'

/** Accueil (#1683): who came, how far they got, what stops them. */
export function HomePage() {
  const today = useFigures().data?.today
  return (
    <Page page={ADMIN_PAGES.home} description={today && longDay(today)}>
      <WithFigures>{(figures) => <Home {...figures} />}</WithFigures>
    </Page>
  )
}

function Home(figures: Figures) {
  const { testers, today, base, blocks } = figures
  const navigate = useNavigate()
  const [shown, setShown] = useState<Reading | null>(null)
  const [open, setOpen] = useState(false)
  const show = (reading: Reading) => {
    setShown(reading)
    setOpen(true)
  }
  const active = useMemo(
    () => readingOf('active', testers, today),
    [testers, today],
  )
  const steps = useMemo(() => journeyOf(testers, today), [testers, today])

  return (
    <div className="space-y-8">
      {baseOf(active) > 0 && (
        <Came reading={active} onOpen={() => show(active)} />
      )}
      <TimeTogether people={testers} today={today} />
      <StepLines people={testers} steps={steps} onOpen={show} />
      {blocks.length > 0 && (
        <Section title="Ce qui bloque" end={<SeeBlocks />}>
          <BlockRows
            blocks={blocks}
            base={base}
            onOpen={() => void navigate({ href: ADMIN_PATHS.blocks })}
          />
        </Section>
      )}

      <ReadingPanel
        reading={shown}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  )
}

function SeeBlocks() {
  return (
    <AdminLink
      to={ADMIN_PATHS.blocks}
      className="bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative inline-flex shrink-0 items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] [&_svg]:size-3.5"
    >
      Tout voir
      <ChevronRightIcon aria-hidden />
    </AdminLink>
  )
}
