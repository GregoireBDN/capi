import { SettingsIcon } from '#/components/settings'
import { useModuleOn } from '#/lib/modules'
import { PRIVACY_FACTS } from './privacy-facts'

/**
 * The six facts, a few words each: in the sheet before a first import (#670)
 * and on top of `/confidentialite`.
 */
export function PrivacyFactRows() {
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
              {f.brief}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}
