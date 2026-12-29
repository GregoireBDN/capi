import { Button } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { DownloadIcon, Trash2Icon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SettingsIcon } from '#/components/settings'
import { ROUTES } from '#/lib/routes'
import { useModuleOn } from '#/lib/modules'
import { PRIVACY_FACTS } from './privacy-facts'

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
          <SettingsIcon icon={f.icon} tone={f.tone} />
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
        <Button asChild size="lg" variant="danger" outline>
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
 * Réglages › Confidentialité (#552): the testers' notice, read before a
 * friend imports anything. The owner's direction « B · Une ligne par
 * question » (2026-11-29): what, where, who, trackers, Claude, how long,
 * each answer written in full; then what the counters say of a tester
 * (#1523, `tester`), the database accesses (#743, `transparency`), and how
 * to leave.
 */
export function PrivacyNotice({
  tester,
  transparency,
}: {
  tester?: ReactNode
  transparency?: ReactNode
}) {
  return (
    <div className="space-y-5">
      <PrivacyFactRows />
      {tester}
      {transparency}
      <Leave />
    </div>
  )
}
