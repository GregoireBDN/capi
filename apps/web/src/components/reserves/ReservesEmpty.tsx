import { Button, Card, CardContent, Meter } from '@capi/ui'
import { MountainIcon, ShieldIcon } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'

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
            color="var(--chart-1)"
            name="Matelas"
            hint="imprévus"
            fill={0.7}
          />
          <GhostTube
            icon={MountainIcon}
            color="var(--chart-1)"
            name="Un projet"
            hint="vacances, voiture…"
            fill={0.5}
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
  fill,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  color: string
  name: string
  hint: string
  /** How full it is drawn. */
  fill: number
}) {
  return (
    <div className="card-surface relative flex h-[2.2rem] items-center gap-1.5 rounded-card px-2.5">
      <Meter
        variant="backdrop"
        tint="flat"
        value={fill}
        max={1}
        color={color}
      />
      <Icon className="relative size-4 shrink-0" style={{ color }} />
      <span className="relative flex-1 truncate text-sm font-semibold">
        {name}
      </span>
      <span className="text-muted-foreground relative truncate text-xs">
        {hint}
      </span>
    </div>
  )
}
