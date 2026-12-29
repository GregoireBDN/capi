import { securityState } from '@capi/shared/security'
import {
  modulesValue,
  pushValue,
  securityValue,
  settingBlocks,
  SETTINGS,
  THEME_WORDS,
} from '@capi/shared/settings-list'
import type {
  SettingBlock,
  SettingId,
  SettingTone,
  SettingValue,
} from '@capi/shared/settings-list'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import { dataKeyQuery, modulesQuery, useMe, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { SettingTile } from '#/ui/SettingTile'
import { T } from '#/ui/T'
import { ONLY_ON_WEB, SETTING_PAGES } from './setting-pages'
import type { AppSetting } from './setting-pages'

const toneOf = (tone: SettingTone, theme: Theme): string =>
  ({
    blue: theme.primary,
    violet: theme.chart7,
    orange: theme.chart2,
    green: theme.done,
  })[tone]

const inApp = (id: SettingId): id is AppSetting =>
  !(ONLY_ON_WEB as readonly SettingId[]).includes(id)

/** What is set now, on the right of the rows that have something to say. */
function useSettingValues(
  push: string | undefined,
): Partial<Record<SettingId, SettingValue>> {
  const me = useMe().data
  const dataKey = useQuery(dataKeyQuery).data
  const modules = useQuery({
    ...modulesQuery,
    enabled: me?.role !== 'admin',
  }).data?.modules
  return {
    security: securityValue(dataKey && securityState(dataKey)),
    notifications: pushValue(push),
    appearance: { words: THEME_WORDS[me?.theme ?? 'auto'] },
    modules: modulesValue(modules),
  }
}

/**
 * Réglages' rows in blocks (#1643, the owner's « Blocs et icônes pleines »),
 * the web page's own: a white icon on a solid tile, the name, what is set.
 */
export function SettingsBlocks({
  push,
}: {
  /** Where this phone's notifications stand. */
  push: string | undefined
}) {
  const admin = useMe().data?.role === 'admin'
  const isOn = useModules()
  const values = useSettingValues(push)
  const hidden: SettingId[] = [...ONLY_ON_WEB]
  if (!isOn('fuel')) hidden.push('cars')
  return settingBlocks({ admin, hidden }).map((block) => (
    <Block key={block.label} block={block} values={values} />
  ))
}

function Block({
  block: { label, tone, items },
  values,
}: {
  block: SettingBlock
  values: Partial<Record<SettingId, SettingValue>>
}) {
  const theme = useTheme()
  return (
    <Card accessibilityLabel={label} style={{ paddingVertical: 4 }}>
      {items.filter(inApp).map((id) => {
        const value = values[id]
        return (
          <Row
            key={id}
            slim
            leading={
              <SettingTile
                glyph={SETTINGS[id].glyph}
                color={toneOf(tone, theme)}
              />
            }
            title={SETTINGS[id].label}
            amount={
              value && (
                <T
                  size={16.5}
                  weight={value.warn ? 500 : 400}
                  color={value.warn ? theme.amber : theme.muted}
                  numberOfLines={1}
                >
                  {value.words}
                </T>
              )
            }
            onPress={() => {
              haptic.open()
              router.push(SETTING_PAGES[id])
            }}
          />
        )
      })}
    </Card>
  )
}
