import {
  ACCOUNT_TYPE_OPTIONS,
  EVERYDAY_ACCOUNT_TYPES,
} from '@capi/shared/account-form'
import { moduleOfAccountType } from '@capi/shared/modules'
import { ScrollView, View } from 'react-native'
import type { AccountType } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

type Option = (typeof ACCOUNT_TYPE_OPTIONS)[number]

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
      {options.map(({ type, label }) => {
        const { icon, tone } = ACCOUNT_ICONS[type]
        return (
          <Row
            key={type}
            card
            leading={<Disc icon={icon} color={theme[tone]} />}
            title={label}
            onPress={() => {
              haptic.choice()
              onPick(type)
            }}
          />
        )
      })}
    </View>
  )
}

/**
 * « Quel compte ? » (#1276), what a new account starts from: its type
 * decides the rest of the form. The kinds of a module off leave (#983). A
 * crypto account is made from Crypto, with its exchange or wallet (#1341).
 */
export function TypePage({ onPick }: { onPick: (type: AccountType) => void }) {
  const isOn = useModules()
  const options = ACCOUNT_TYPE_OPTIONS.filter(({ type }) => {
    const module = moduleOfAccountType(type)
    return type !== 'crypto' && (!module || isOn(module))
  })
  const everyday = (type: AccountType) => EVERYDAY_ACCOUNT_TYPES.includes(type)
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 60,
        gap: 18,
      }}
    >
      <T size={22} weight={600} accessibilityRole="header">
        Quel compte ?
      </T>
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
    </ScrollView>
  )
}
