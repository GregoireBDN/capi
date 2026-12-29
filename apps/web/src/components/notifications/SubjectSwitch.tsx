import type { GlyphName } from '@capi/shared/phosphor.gen'
import { Switch } from '@capi/ui'
import { SettingsTile } from '#/components/settings'

/** A subject whole, on top of its page; security is shown locked. */
export function SubjectSwitch({
  label,
  glyph,
  checked,
  locked,
  onChange,
}: {
  label: string
  glyph: GlyphName
  checked: boolean
  locked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="card-surface rounded-card flex min-h-[60px] items-center gap-3 px-3 text-sm font-medium">
      <SettingsTile glyph={glyph} tone="blue" />
      <span className="min-w-0 flex-1">{label}</span>
      <Switch checked={checked} disabled={locked} onCheckedChange={onChange} />
    </label>
  )
}
