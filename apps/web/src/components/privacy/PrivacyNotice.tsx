import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { DownloadIcon, Trash2Icon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Fragment, useState } from 'react'
import { SETTINGS_TONES } from '#/components/settings/SettingsList'
import type { SettingsTone } from '#/components/settings/SettingsList'
import { ROUTES } from '#/lib/routes'
import { PRIVACY_FACTS } from './privacy-facts'

function Tint({ icon: Icon, tone }: { icon: LucideIcon; tone: SettingsTone }) {
  return (
    <span
      aria-hidden
      className={cn(
        // 40px whatever the root size (the app's rem is 22px).
        'flex size-[40px] shrink-0 items-center justify-center rounded-[12px] [&_svg]:size-[22px]',
        SETTINGS_TONES[tone],
      )}
    >
      <Icon />
    </span>
  )
}

/**
 * Six tiles, two by two; a tap shows the whole answer right under the
 * tile's row (a second tap, or another tile, folds it).
 */
function Tiles() {
  const [open, setOpen] = useState<string | null>(null)
  const openIndex = PRIVACY_FACTS.findIndex((f) => f.key === open)
  // The answer follows the row of its tile (2 per row).
  const answerAfter = openIndex < 0 ? -1 : openIndex - (openIndex % 2) + 1
  return (
    <ul className="grid grid-cols-2 items-start gap-2.5">
      {PRIVACY_FACTS.map((f, index) => (
        <Fragment key={f.key}>
          <li className="h-full">
            <button
              type="button"
              aria-expanded={open === f.key}
              aria-controls={open === f.key ? 'privacy-answer' : undefined}
              onClick={() => setOpen(open === f.key ? null : f.key)}
              className={cn(
                'glass-card rounded-card flex h-full w-full flex-col items-start gap-2 p-3 text-left outline-none',
                'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                open === f.key && 'ring-primary ring-2',
              )}
            >
              <Tint icon={f.icon} tone={f.tone} />
              <span className="text-sm leading-tight font-semibold">
                {f.title}
              </span>
              <span className="text-muted-foreground text-xs leading-snug">
                {f.short}
              </span>
            </button>
          </li>
          {index === answerAfter && (
            <li
              id="privacy-answer"
              className="glass-card rounded-card col-span-2 p-3 text-sm text-pretty"
            >
              {PRIVACY_FACTS[openIndex].detail}
            </li>
          )}
        </Fragment>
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
        Une question ? Écrivez à la personne qui vous a invité.
      </p>
    </div>
  )
}

/**
 * Réglages › Vos données ici (#552): the testers' notice, read before a
 * friend imports anything. The owner's direction « A · Six tuiles »: one
 * tile per question (what, where, who, trackers, Claude, how long), a tap
 * shows the whole answer; then how to leave.
 */
export function PrivacyNotice() {
  return (
    <div className="space-y-5">
      <Tiles />
      <Leave />
    </div>
  )
}
