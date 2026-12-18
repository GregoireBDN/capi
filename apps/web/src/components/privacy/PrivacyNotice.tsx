import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { DownloadIcon, Trash2Icon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SETTINGS_TONES } from '#/components/settings'
import type { SettingsTone } from '#/components/settings'
import { ROUTES } from '#/lib/routes'
import { useModuleOn } from '#/lib/modules'
import { PRIVACY_FACTS } from './privacy-facts'

function Tint({ icon: Icon, tone }: { icon: LucideIcon; tone: SettingsTone }) {
  return (
    <span
      aria-hidden
      className={cn(
        // 32px whatever the root size (the app's rem is 22px), like Réglages.
        'flex size-[32px] shrink-0 items-center justify-center rounded-[8px] [&_svg]:size-[18px]',
        SETTINGS_TONES[tone],
      )}
    >
      <Icon />
    </span>
  )
}

/**
 * One row per question, its whole answer under its title. Also shown in the
 * sheet before a first import (#670).
 */
export function PrivacyFactRows({ brief = false }: { brief?: boolean }) {
  // No line about Claude while « Assistant IA » is off (#1053): nothing
  // can be connected then.
  const assistant = useModuleOn('assistant')
  return (
    <ul
      aria-label="Vos données"
      className="card-surface rounded-card overflow-hidden py-1"
    >
      {PRIVACY_FACTS.filter((f) => assistant || f.key !== 'claude').map((f) => (
        <li key={f.key} className="flex items-start gap-3 px-3 py-2.5">
          <Tint icon={f.icon} tone={f.tone} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{f.title}</span>
            <span className="text-muted-foreground block text-xs text-pretty">
              {brief ? f.brief : f.detail}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Leave() {
  return (
    <div className="space-y-2.5">
      <div className="grid gap-2.5">
        <Button asChild size="lg" variant="secondary">
          <Link to={ROUTES.settingsData}>
            <DownloadIcon />
            Télécharger mes données
          </Link>
        </Button>
        <Button asChild size="lg" variant="danger" ghost>
          <Link to={ROUTES.settingsDanger}>
            <Trash2Icon />
            Supprimer mon compte
          </Link>
        </Button>
      </div>
      <p className="text-muted-foreground text-center text-xs text-pretty">
        Tout le détail :{' '}
        <Link
          to={ROUTES.privacyPolicy}
          className="text-foreground touch-hitbox relative font-medium"
        >
          politique de confidentialité
        </Link>
      </p>
    </div>
  )
}

/**
 * Réglages › Vos données ici (#552): the testers' notice, read before a
 * friend imports anything. The owner's direction « B · Une ligne par
 * question » (2026-11-29): what, where, who, trackers, Claude, how long,
 * each answer written in full; then the database accesses (#743,
 * `transparency`), then how to leave.
 */
export function PrivacyNotice({ transparency }: { transparency?: ReactNode }) {
  return (
    <div className="space-y-5">
      <PrivacyFactRows />
      {transparency}
      <Leave />
    </div>
  )
}
