import { Button, Card, CardContent } from '@capi/ui'
import { MountainIcon, ShieldIcon } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import { HATCHED } from '#/components/envelopes'

/**
 * Réserves with none yet (#1075): two ghost tubes say what a reserve is (a
 * cushion, a project), one line says it is money set aside goal by goal
 * and that nothing moves on the accounts; « Créer mon matelas » first,
 * « Autre réserve » as the quiet second way.
 */
export function ReservesEmpty({
  onCushion,
  onCreate,
}: {
  onCushion: () => void
  onCreate: () => void
}) {
  return (
    <Card>
      <CardContent className="space-y-5 py-2 text-center">
        <div aria-hidden="true" className="space-y-3 text-left opacity-60">
          <GhostTube
            icon={ShieldIcon}
            color="var(--chart-3)"
            name="Matelas"
            hint="imprévus"
          />
          <GhostTube
            icon={MountainIcon}
            color="var(--chart-1)"
            name="Un projet"
            hint="vacances, voiture…"
          />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-balance">
            Ton argent mis de côté, but par but
          </h2>
          <p className="text-muted-foreground text-sm">
            Rien ne bouge sur tes comptes
          </p>
        </div>
        <div className="flex flex-col items-stretch gap-1">
          <Button iconStart={<ShieldIcon />} onClick={onCushion}>
            Créer mon matelas
          </Button>
          <Button variant="secondary" ghost onClick={onCreate}>
            Autre réserve
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function GhostTube({
  icon: Icon,
  color,
  name,
  hint,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  color: string
  name: string
  hint: string
}) {
  return (
    <div
      className="card-surface flex h-[2.2rem] items-center gap-1.5 rounded-2xl px-2.5"
      style={{ backgroundImage: HATCHED }}
    >
      <Icon className="size-4 shrink-0" style={{ color }} />
      <span className="flex-1 truncate text-sm font-semibold">{name}</span>
      <span className="text-muted-foreground truncate text-xs">{hint}</span>
    </div>
  )
}
