import {
  childrenOn,
  MODULE_GLYPHS,
  moduleChildren,
  soonLast,
} from '@capi/shared/module-settings'
import { MODULE_GROUPS, MODULES } from '@capi/shared/modules'
import type { ModuleId, ModuleStates } from '@capi/shared/modules'
import { router } from 'expo-router'
import { moduleTone } from '#/lib/module-tones'
import { useModuleClosed } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { LoadError } from '#/ui/LoadError'
import { SetRow } from '#/ui/SetRow'
import { SettingTile } from '#/ui/SettingTile'
import { TileSwitchRow } from '#/ui/TileSwitchRow'
import { SettingsSection } from './SettingsRows'
import { useModuleSwitch } from './use-module-switch'

const CARD = { paddingVertical: 4, overflow: 'hidden' } as const

interface ModuleRowProps {
  id: ModuleId
  states: ModuleStates
  /** The module whose switched-off page led here. */
  marked?: ModuleId
  /** Closed to the account (`EARLY_MODULES`). */
  soon?: boolean
  onSwitch: (id: ModuleId, on: boolean) => void
}

function ModuleRow({ id, states, marked, soon, onSwitch }: ModuleRowProps) {
  const theme = useTheme()
  return (
    <TileSwitchRow
      glyph={MODULE_GLYPHS[id]}
      color={theme[moduleTone(id)]}
      title={MODULES[id].label}
      line={MODULES[id].explainer}
      marked={marked === id}
      soon={soon}
      value={states[id]}
      onChange={(on) => onSwitch(id, on)}
    />
  )
}

/** A module with others in it: how many are on; it opens its own page. */
function ParentRow({ id, states }: ModuleRowProps) {
  const theme = useTheme()
  return (
    <SetRow
      tile={
        <SettingTile glyph={MODULE_GLYPHS[id]} color={theme[moduleTone(id)]} />
      }
      title={MODULES[id].label}
      value={childrenOn(id, states)}
      onOpen={() => router.push(`/settings/modules/${id}`)}
    />
  )
}

/**
 * Réglages › Modules (#981; the owner's « Liste, icônes Phosphor », #1646),
 * the web page's own: one row a module in its section's card, a white open
 * source icon on the section's colour. A module with others in it says
 * « 3 activés » and opens on its own page, where its switch is: never a tree.
 */
export function ModulesList({ marked }: { marked?: ModuleId }) {
  const { modules, states, onSwitch } = useModuleSwitch()
  if (!states) return <Unread modules={modules} />
  return MODULE_GROUPS.map(({ label, modules: ids }) => (
    <SettingsSection key={label} title={label}>
      <Card style={CARD}>
        {ids.map((id) => {
          const Line = moduleChildren(id).length > 0 ? ParentRow : ModuleRow
          return (
            <Line
              key={id}
              id={id}
              states={states}
              marked={marked}
              onSwitch={onSwitch}
            />
          )
        })}
      </Card>
    </SettingsSection>
  ))
}

/**
 * What is in one module (#1646): its own switch, then one a module in it.
 * Switching one of them on switches the module on with it (ADR 0013 § 4).
 */
export function ModuleParts({
  parent,
  marked,
}: {
  parent: ModuleId
  marked?: ModuleId
}) {
  const { modules, states, onSwitch } = useModuleSwitch()
  const isClosed = useModuleClosed()
  if (!states) return <Unread modules={modules} />
  const inside = soonLast(
    moduleChildren(parent).map((id) => ({ id, soon: isClosed(id) })),
  )
  return (
    <>
      <Card style={CARD}>
        <ModuleRow id={parent} states={states} onSwitch={onSwitch} />
      </Card>
      <SettingsSection title="En détail">
        <Card style={CARD}>
          {inside.map(({ id, soon }) => (
            <ModuleRow
              key={id}
              soon={soon}
              id={id}
              states={states}
              marked={marked}
              onSwitch={onSwitch}
            />
          ))}
        </Card>
      </SettingsSection>
    </>
  )
}

function Unread({
  modules,
}: {
  modules: ReturnType<typeof useModuleSwitch>['modules']
}) {
  return (
    <LoadError
      error={modules.error}
      busy={modules.isFetching}
      onRetry={() => void modules.refetch()}
    />
  )
}
