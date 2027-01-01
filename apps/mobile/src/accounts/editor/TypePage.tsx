import {
  ACCOUNT_TYPE_OPTIONS,
  EVERYDAY_ACCOUNT_TYPES,
} from '@capi/shared/account-form'
import { soonLast } from '@capi/shared/module-settings'
import { moduleOfAccountType } from '@capi/shared/modules'
import { View } from 'react-native'
import type { AccountType } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useAccountTypeClosed, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SoonTag } from '#/ui/SoonTag'
import { T } from '#/ui/T'
import { PanelPage } from '#/ui/PanelPage'

type Option = (typeof ACCOUNT_TYPE_OPTIONS)[number] & { soon: boolean }

/** One group of the list: a key per type, one a line, in its colour. */
function TypeGroup({
  title,
  options,
  onPick,
}: {
  title: string
  options: readonly Option[]
  onPick: (type: AccountType) => void
}) {
  const theme = useTheme()
  if (options.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <T
        size={16.5}
        weight={600}
        accessibilityRole="header"
        style={{ paddingHorizontal: 6 }}
      >
        {title}
      </T>
      {options.map(({ type, label, soon }) => {
        const { icon, tone } = ACCOUNT_ICONS[type]
        return (
          <Row
            key={type}
            card
            leading={
              <Disc
                icon={icon}
                color={soon ? theme.muted : theme[tone]}
                solid={!soon}
              />
            }
            title={label}
            trailing={soon ? <SoonTag /> : undefined}
            onPress={
              soon
                ? undefined
                : () => {
                    haptic.choice()
                    onPick(type)
                  }
            }
          />
        )
      })}
    </View>
  )
}

/**
 * « Quel compte ? » (#1276), what a new account starts from: its type
 * decides the rest of the form. The kinds of a module off leave (#983),
 * one closed to the account is to come. A
 * crypto account is made from Crypto, with its exchange or wallet (#1341).
 */
export function TypePage({ onPick }: { onPick: (type: AccountType) => void }) {
  const isOn = useModules()
  const isClosed = useAccountTypeClosed()
  const options = soonLast(
    ACCOUNT_TYPE_OPTIONS.map((option) => ({
      ...option,
      soon: isClosed(option.type),
    })).filter(({ type, soon }) => {
      if (soon) return isOn('investments')
      const module = moduleOfAccountType(type)
      return type !== 'crypto' && (!module || isOn(module))
    }),
  )
  const everyday = (type: AccountType) => EVERYDAY_ACCOUNT_TYPES.includes(type)
  return (
    <PanelPage title="Quel compte ?">
      <TypeGroup
        title="Au quotidien"
        options={options.filter(({ type }) => everyday(type))}
        onPick={onPick}
      />
      <TypeGroup
        title="Placements"
        options={options.filter(({ type }) => !everyday(type))}
        onPick={onPick}
      />
    </PanelPage>
  )
}
