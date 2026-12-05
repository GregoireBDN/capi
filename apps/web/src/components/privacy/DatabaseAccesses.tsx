import { useQuery, queryOptions } from '@tanstack/react-query'
import { CopyIcon, ShieldCheckIcon, TerminalIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { transparencyControllerDatabaseAccesses } from '#/api'
import type { DatabaseAccessesDto } from '#/api'
import { SettingsIcon } from '#/components/settings/SettingsList'
import type { SettingsTone } from '#/components/settings/SettingsList'
import { unwrap } from '#/lib/queries'

export const databaseAccessesQuery = queryOptions({
  queryKey: ['transparency', 'database-accesses'],
  queryFn: () =>
    unwrap(transparencyControllerDatabaseAccesses({ throwOnError: false })),
  staleTime: 0,
})

type Access = DatabaseAccessesDto['accesses'][number]

export const ACCESS_KINDS: Record<
  Access['kind'],
  { label: string; icon: LucideIcon; tone: SettingsTone }
> = {
  direct: { label: 'Accès direct', icon: TerminalIcon, tone: 'warning' },
  dump: { label: 'Copie de la base', icon: CopyIcon, tone: 'danger' },
}

const dateTime = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/**
 * « Transparence » (#743, ADR 0011 option A): every time the person who
 * runs the server opened the database outside the app, when and how, never
 * what. Nothing while the server does not record them.
 */
export function DatabaseAccessesView({ data }: { data: DatabaseAccessesDto }) {
  if (!data.recorded) return null
  return (
    <section aria-labelledby="transparency-title" className="space-y-2">
      <h2
        id="transparency-title"
        className="text-muted-foreground px-1 text-xs font-medium"
      >
        Transparence
      </h2>
      <ul
        aria-labelledby="transparency-title"
        className="glass-card rounded-card overflow-hidden py-1"
      >
        {data.accesses.length === 0 ? (
          <li className="flex items-center gap-3 px-3 py-2.5">
            <SettingsIcon icon={ShieldCheckIcon} tone="success" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">
                Aucun accès direct
              </span>
              <span className="text-muted-foreground block text-xs text-pretty">
                Chaque ouverture de la base hors de l’app s’affiche ici.
              </span>
            </span>
          </li>
        ) : (
          data.accesses.map((access) => {
            const kind = ACCESS_KINDS[access.kind]
            return (
              <li
                key={`${access.at}-${access.kind}`}
                className="flex items-center gap-3 px-3 py-2.5"
              >
                <SettingsIcon icon={kind.icon} tone={kind.tone} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {kind.label}
                  </span>
                  <time
                    dateTime={access.at}
                    className="text-muted-foreground block text-xs tabular-nums"
                  >
                    {dateTime.format(new Date(access.at))}
                  </time>
                </span>
              </li>
            )
          })
        )}
      </ul>
    </section>
  )
}

export function DatabaseAccesses() {
  const { data } = useQuery(databaseAccessesQuery)
  return data ? <DatabaseAccessesView data={data} /> : null
}
