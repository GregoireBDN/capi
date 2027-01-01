import {
  childrenOn,
  MODULE_GLYPHS,
  moduleChildren,
  moduleTone,
  soonLast,
} from '@capi/shared/module-settings'
import { MODULES, MODULE_GROUPS } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { useEffect } from 'react'
import {
  SettingsGroup,
  SettingsLinkRow,
  SettingsSwitchRow,
} from '#/components/settings'
import { ROUTES } from '#/lib/routes'
import { useModuleClosed } from '#/lib/modules'
import { useModuleSwitch } from './use-module-switch'

const tileOf = (id: ModuleId) => ({
  glyph: MODULE_GLYPHS[id],
  tone: moduleTone(id),
})

/** Brings the row a switched-off page led to in sight. */
function useInSight(highlight: ModuleId | undefined) {
  useEffect(() => {
    if (highlight)
      document
        .getElementById(`module-${highlight}`)
        ?.scrollIntoView({ block: 'center' })
  }, [highlight])
}

function Unread() {
  return (
    <p className="text-muted-foreground text-sm">
      Les modules n’ont pas pu être lus. Réessayez plus tard.
    </p>
  )
}

/**
 * Réglages › Modules (#981; the owner's « Liste, icônes Phosphor », #1646):
 * one row a module, a white open source icon on its section's colour, its
 * few words and its switch. A module with others in it (Placements) says
 * « 3 activés » and opens on a page of its own, where its switch is: never
 * a tree, nor a badge. `highlight` is the module whose switched-off page led
 * here (ADR 0013 § 5).
 */
export function ModulesSettings({ highlight }: { highlight?: ModuleId }) {
  const { states, onSwitch, question } = useModuleSwitch()
  useInSight(highlight)
  if (!states) return <Unread />
  return (
    <div className="space-y-4">
      {MODULE_GROUPS.map((group) => (
        <SettingsGroup key={group.label} title={group.label}>
          {group.modules.map((id) =>
            moduleChildren(id).length === 0 ? (
              <SettingsSwitchRow
                key={id}
                id={`module-${id}`}
                tile={tileOf(id)}
                title={MODULES[id].label}
                state={MODULES[id].explainer}
                highlighted={highlight === id}
                checked={states[id]}
                onCheckedChange={(on) => onSwitch(id, on)}
              />
            ) : (
              <SettingsLinkRow
                key={id}
                to={ROUTES.settingsModulesOf}
                params={{ parent: id }}
                {...tileOf(id)}
                title={MODULES[id].label}
                value={{ words: childrenOn(id, states) }}
              />
            ),
          )}
        </SettingsGroup>
      ))}
      {question}
    </div>
  )
}

/**
 * What is in one module (#1646): its own switch, then one a module in it.
 * Switching one of them on switches the module on with it (ADR 0013 § 4).
 */
export function ModuleParts({
  parent,
  highlight,
}: {
  parent: ModuleId
  highlight?: ModuleId
}) {
  const { states, onSwitch, question } = useModuleSwitch()
  const isClosed = useModuleClosed()
  useInSight(highlight)
  if (!states) return <Unread />
  const row = (id: ModuleId, soon = false) => (
    <SettingsSwitchRow
      key={id}
      id={`module-${id}`}
      tile={tileOf(id)}
      title={MODULES[id].label}
      state={MODULES[id].explainer}
      highlighted={highlight === id}
      checked={states[id]}
      soon={soon}
      onCheckedChange={(on) => onSwitch(id, on)}
    />
  )
  return (
    <div className="space-y-4">
      <SettingsGroup label={MODULES[parent].label}>{row(parent)}</SettingsGroup>
      <SettingsGroup title="En détail">
        {soonLast(
          moduleChildren(parent).map((id) => ({ id, soon: isClosed(id) })),
        ).map(({ id, soon }) => row(id, soon))}
      </SettingsGroup>
      {question}
    </div>
  )
}
