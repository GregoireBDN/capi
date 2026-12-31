import {
  accessCount,
  accessTime,
  DATABASE_ACCESS,
  DATABASE_ACCESS_LABELS,
} from '@capi/shared/privacy'
import { Sheet, SheetBar, SheetContent, useIsMobile } from '@capi/ui'
import { useQuery, queryOptions } from '@tanstack/react-query'
import { CopyIcon, ShieldCheckIcon, TerminalIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { transparencyControllerDatabaseAccesses } from '#/api'
import type { DatabaseAccessesDto } from '#/api'
import {
  SettingsButtonRow,
  SettingsGroup,
  SettingsIcon,
} from '#/components/settings'
import type { SettingsTone } from '#/components/settings'
import { unwrap } from '#/lib/queries'

const databaseAccessesQuery = queryOptions({
  queryKey: ['transparency', 'database-accesses'],
  queryFn: () =>
    unwrap(transparencyControllerDatabaseAccesses({ throwOnError: false })),
  staleTime: 0,
})

type Access = DatabaseAccessesDto['accesses'][number]

const ACCESS_KINDS: Record<
  Access['kind'],
  { label: string; icon: LucideIcon; tone: SettingsTone }
> = {
  direct: {
    label: DATABASE_ACCESS_LABELS.direct,
    icon: TerminalIcon,
    tone: 'warning',
  },
  dump: { label: DATABASE_ACCESS_LABELS.dump, icon: CopyIcon, tone: 'danger' },
}

/** Every opening of the last year, when and how, never what. */
function AccessList({ accesses }: { accesses: Access[] }) {
  if (accesses.length === 0)
    return (
      <div className="flex items-center gap-3 px-3 py-2.5 text-sm">
        <SettingsIcon icon={ShieldCheckIcon} tone="success" />
        <span className="font-medium">{DATABASE_ACCESS.none}</span>
      </div>
    )
  return (
    <SettingsGroup label={DATABASE_ACCESS.title}>
      {accesses.map((access) => {
        const kind = ACCESS_KINDS[access.kind]
        return (
          <li
            key={`${access.at}-${access.kind}`}
            className="flex items-center gap-3 px-3 py-2.5"
          >
            <SettingsIcon icon={kind.icon} tone={kind.tone} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{kind.label}</span>
              <time
                dateTime={access.at}
                className="text-muted-foreground block text-xs tabular-nums"
              >
                {accessTime(access.at)}
              </time>
            </span>
          </li>
        )
      })}
    </SettingsGroup>
  )
}

/**
 * « Accès de Capi » (#743, ADR 0011 option A): how many times the person who
 * runs the server opened the database outside the app; each one's date in a
 * panel. Nothing while the server does not record them.
 */
export function DatabaseAccessesView({ data }: { data: DatabaseAccessesDto }) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  if (!data.recorded) return null
  return (
    <>
      <SettingsButtonRow
        tile={{ glyph: 'clock', tone: 'blue' }}
        title={DATABASE_ACCESS.title}
        value={{ words: accessCount(data.accesses.length) }}
        opens
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={isMobile ? 'bottom' : 'center'}>
          <SheetBar title={DATABASE_ACCESS.title} />
          <div className="px-4 pt-2 pb-5">
            <AccessList accesses={data.accesses} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

export function DatabaseAccesses() {
  const { data } = useQuery(databaseAccessesQuery)
  return data ? <DatabaseAccessesView data={data} /> : null
}
