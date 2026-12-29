import {
  moduleChildren,
  moduleParent,
  moduleSection,
  statesOfModules,
} from '@capi/shared/module-settings'
import {
  dependentsOf,
  MODULE_GROUPS,
  MODULES,
  switchModule,
} from '@capi/shared/modules'
import type { ModuleId, ModuleStates } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Switch, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { moduleTone } from '#/lib/module-tones'
import { modulesQuery } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { ModulePicture } from './ModulePicture'
import { switchModuleTo } from './queries'

const CHECK = 26

/** A sub-module as a full-width tile: its picture, its name, a check. */
function ChildTile({
  id,
  on,
  locked,
  ringed,
  onSwitch,
}: {
  id: ModuleId
  on: boolean
  /** Its parent is off. */
  locked: boolean
  ringed: boolean
  onSwitch: (on: boolean) => void
}) {
  const theme = useTheme()
  // The owner's « A · Section » (#1097): on, the tile takes its section's
  // tint and the check its colour, the picture sits on white; off, a flat
  // grey tile, a grey picture, an empty ring.
  const colour = theme[moduleTone(id)]
  return (
    <Press
      sink={0.98}
      disabled={locked}
      accessibilityRole="switch"
      accessibilityLabel={MODULES[id].label}
      accessibilityState={{ checked: on, disabled: locked }}
      onPress={() => {
        haptic.key()
        onSwitch(!on)
      }}
      style={{
        minHeight: 52,
        borderRadius: 18,
        paddingHorizontal: 12,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
        opacity: locked ? 0.45 : 1,
        backgroundColor: on ? mix(colour, theme.card, 0.18) : theme.control,
        borderWidth: ringed ? 2 : 0,
        borderColor: theme.primary,
      }}
    >
      <ModulePicture
        id={id}
        width={38}
        off={!on}
        plate={on ? theme.card : undefined}
      />
      <T
        size={18}
        weight={on ? 500 : 400}
        color={on ? theme.foreground : theme.muted}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {MODULES[id].label}
      </T>
      <View
        style={{
          width: CHECK,
          height: CHECK,
          borderRadius: CHECK / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on ? colour : undefined,
          borderWidth: on ? 0 : 2,
          borderColor: theme.muted,
        }}
      >
        {on && (
          <Check
            size={14}
            strokeWidth={3.5}
            color={mix(colour, '#000000', 0.3)}
          />
        )}
      </View>
    </Press>
  )
}

/**
 * A module's card: its picture, its name, its few words and its switch,
 * then its sub-modules as full-width tiles, one per line, locked while the
 * parent is off (the owner's « D · Tuiles » in one column, #1097).
 */
function ModuleCard({
  id,
  states,
  ringed,
  onSwitch,
  onPlaced,
}: {
  id: ModuleId
  states: ModuleStates
  ringed?: ModuleId
  onSwitch: (id: ModuleId, on: boolean) => void
  /** Where the card starts in its section, to bring it in sight. */
  onPlaced: (y: number) => void
}) {
  const theme = useTheme()
  const { label, explainer } = MODULES[id]
  const kids = moduleChildren(id)
  return (
    <Card
      onLayout={({ nativeEvent }) => onPlaced(nativeEvent.layout.y)}
      style={{
        padding: 14,
        gap: 12,
        borderWidth: ringed === id ? 2 : 0,
        borderColor: theme.primary,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        <ModulePicture id={id} off={!states[id]} />
        <View style={{ flex: 1 }}>
          <T weight={500} numberOfLines={1}>
            {label}
          </T>
          <T size={15.5} color={theme.muted}>
            {explainer}
          </T>
        </View>
        <Switch
          accessibilityLabel={label}
          value={states[id]}
          trackColor={{ true: theme.primary, false: theme.track }}
          onValueChange={(on) => {
            haptic.key()
            onSwitch(id, on)
          }}
        />
      </View>
      {kids.map((child) => (
        <ChildTile
          key={child}
          id={child}
          on={states[child]}
          locked={!states[id]}
          ringed={ringed === child}
          onSwitch={(on) => onSwitch(child, on)}
        />
      ))}
    </Card>
  )
}

/**
 * Réglages › Modules (#981, the owner's « B · Vignette »): one card per
 * module, a module that depends on another nested under it. A switch hides
 * or shows, never deletes or recomputes (ADR 0013 § 1); switching a parent
 * off asks first, in the `/eteindre` panel, when it takes children with it.
 * `ringed` is the module whose switched-off page led here.
 */
export function ModulesList({
  ringed,
  onFound,
}: {
  ringed?: ModuleId
  /** Where the ringed module is on the page. */
  onFound: (y: number) => void
}) {
  const modules = useQuery(modulesQuery)
  const loaded = modules.data?.modules
  const [states, setStates] = useState(() => loaded && statesOfModules(loaded))
  // The `/eteindre` panel and another device switch them too.
  useEffect(() => {
    if (loaded) setStates(statesOfModules(loaded))
  }, [loaded])
  const [sections, setSections] = useState<Partial<Record<number, number>>>({})
  const [place, setPlace] = useState<number>()
  const top = ringed && (moduleParent(ringed) ?? ringed)
  const sectionY = ringed ? sections[moduleSection(ringed)] : undefined
  useEffect(() => {
    if (place !== undefined && sectionY !== undefined) onFound(sectionY + place)
    // Once, when the card's place is known.
  }, [place, sectionY])

  if (!states)
    return (
      <LoadError
        error={modules.error}
        busy={modules.isFetching}
        onRetry={() => void modules.refetch()}
      />
    )

  const onSwitch = (id: ModuleId, enabled: boolean) => {
    const taken = dependentsOf(id).some((other) => states[other])
    if (!enabled && taken) {
      haptic.open()
      return router.push({ pathname: '/eteindre', params: { module: id } })
    }
    const before = states
    setStates(switchModule(states, id, enabled))
    switchModuleTo(id, enabled).catch(() => {
      haptic.refused()
      toastFailed('Module pas changé, réessaie')
      setStates(before)
    })
  }

  return (
    <>
      {MODULE_GROUPS.map(({ label, modules: ids }, index) => (
        <View
          key={label}
          style={{ gap: 11 }}
          onLayout={({ nativeEvent }) => {
            const { y } = nativeEvent.layout
            setSections((known) => ({ ...known, [index]: y }))
          }}
        >
          <SectionTitle>{label}</SectionTitle>
          {ids.map((id) => (
            <ModuleCard
              key={id}
              id={id}
              states={states}
              ringed={ringed}
              onSwitch={onSwitch}
              onPlaced={(y) => {
                if (id === top) setPlace(y)
              }}
            />
          ))}
        </View>
      ))}
    </>
  )
}
