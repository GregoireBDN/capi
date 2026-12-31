import { Sheet, SheetBar, useIsMobile } from '@capi/ui'
import { baseOf } from '@capi/shared/usage-reading'
import type { Reading, Tester } from '@capi/shared/usage-reading'
import { ActivityIcon, LockKeyholeIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader, PageTile } from '#/components/app-shell'
import type { PageBackLink } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { FormSheetBody, HalfSheetContent } from '#/components/sheets'
import { Avatar } from '../charts/bead'
import { VerdictPill } from '../charts/verdict'
import type { AdminPage } from '../paths'

/** A page of the site: its tile, its title, what it holds. */
export function Page({
  page,
  description,
  back,
  children,
}: {
  page: AdminPage
  description?: ReactNode
  /** The page it was opened from. */
  back?: Pick<AdminPage, 'label' | 'to'> & Pick<PageBackLink, 'search'>
  children: ReactNode
}) {
  return (
    <div className="@container space-y-5">
      <PageHeader
        title={page.label}
        description={description}
        back={
          back &&
          ({
            label: back.label,
            to: back.to,
            search: back.search,
          } as PageBackLink)
        }
        leading={<PageTile icon={<page.icon />} back={back !== undefined} />}
      />
      {children}
    </div>
  )
}

export function Section({
  title,
  end,
  children,
}: {
  title: string
  end?: ReactNode
  children: ReactNode
}) {
  return (
    <section>
      <SectionTitle title={title} end={end} />
      {children}
    </section>
  )
}

/** What the site never sees, in one line at a page's end. */
export function Quiet({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 px-1 text-xs [&_svg]:size-4 [&_svg]:shrink-0">
      <LockKeyholeIcon aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function Panel({
  title,
  description,
  open,
  onClose,
  onBack,
  className,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  open: boolean
  onClose: () => void
  /** ‹ back to what the panel showed before. */
  onBack?: () => void
  /** Its width on a computer, when not the usual one. */
  className?: string
  children: ReactNode
}) {
  const phone = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <HalfSheetContent isMobile={phone} className={className}>
        <SheetBar title={title} description={description} onBack={onBack} />
        <FormSheetBody className="pt-1 pb-6">{children}</FormSheetBody>
      </HalfSheetContent>
    </Sheet>
  )
}

export function Group({
  name,
  people,
  off = false,
}: {
  name: string
  people: readonly Tester[]
  off?: boolean
}) {
  if (people.length === 0) return null
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">{name}</p>
      <ul aria-label={name} className="flex flex-wrap gap-2">
        {people.map((t) => (
          <li
            key={t.id}
            className="bg-card flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-medium"
          >
            <Avatar tester={t} off={off} />
            {t.name}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Who did, who did not, who came too recently: how to read a figure. */
export function ReadingPanel({
  reading,
  open,
  onClose,
}: {
  /** Kept while the panel closes. */
  reading: Reading | null
  open: boolean
  onClose: () => void
}) {
  if (!reading) return null
  const count = reading.yes.length
  const base = baseOf(reading)
  const close = Math.abs(reading.goal - count) <= 1
  return (
    <Panel
      open={open}
      onClose={onClose}
      title={`${count} sur ${base}`}
      description={reading.did}
    >
      <div className="flex flex-wrap items-center gap-2">
        <VerdictPill id={reading.verdict} />
        <span className="text-sm">{`Visé : ${reading.goal} sur ${base}`}</span>
      </div>
      <Group name="Oui" people={reading.yes} />
      <Group name="Pas encore" people={reading.no} off />
      <Group
        name="Pas encore, arrivés il y a peu"
        people={reading.recent}
        off
      />
      <Group name="Trop récents, pas comptés" people={reading.early} off />
      <Group name="Refusent d’être comptés" people={reading.refused} off />
      {reading.verdict !== 'early' && close && (
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <ActivityIcon aria-hidden className="size-4 shrink-0" />
          Une personne de plus ou de moins change l’avis.
        </p>
      )}
    </Panel>
  )
}
