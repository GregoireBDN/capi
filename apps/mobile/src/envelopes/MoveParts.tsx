import { Landmark } from 'lucide-react-native'
import { formatCents } from '@capi/shared/money'
import { AmountField } from '#/add/AmountField'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import type { ChoiceLine } from '#/ui/Choices'
import { T } from '#/ui/T'
import type { Source } from './sources'

/** The amount typed, big, on its card. */
export function AmountCard({
  value,
  onChange,
  refused = false,
  label = 'Montant',
  autoFocus = false,
}: {
  value: string
  onChange: (value: string) => void
  /** Drawn in red: more than can be taken. */
  refused?: boolean
  label?: string
  autoFocus?: boolean
}) {
  const theme = useTheme()
  return (
    <Card
      style={{
        paddingVertical: 14,
        paddingHorizontal: 16,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AmountField
        label={label}
        value={value}
        onChange={onChange}
        size={48}
        weight="figure"
        color={refused ? theme.destructive : theme.foreground}
        autoFocus={autoFocus}
      />
      <T
        size={48}
        weight="figure"
        color={theme.muted}
        maxFontSizeMultiplier={1}
      >
        €
      </T>
    </Card>
  )
}

/** What an account's amount is: outside every envelope, or in this one. */
type AmountWord = 'disponibles' | 'de côté'

/** The accounts as rows: their kind's disc, what can be taken there. */
export function accountChoices(
  sources: readonly Source[],
  word: AmountWord,
  theme: Theme,
): ChoiceLine<string>[] {
  return sources.map((source) => {
    const look = source.type ? ACCOUNT_ICONS[source.type] : null
    return {
      value: source.accountId,
      label: source.name,
      icon: look?.icon ?? Landmark,
      color: look ? theme[look.tone] : theme.muted,
      note: `${formatCents(source.cents)} ${word}`,
      disabled: source.cents <= 0,
    }
  })
}

/**
 * The account (#430, the owner: « une liste, avec les badges »): a row per
 * account with its kind's disc and what can be taken there.
 */
export function Accounts({
  sources,
  value,
  onChange,
}: {
  sources: readonly Source[]
  value: string | null
  onChange: (accountId: string) => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 6 }}>
      <ChoiceRows
        value={value}
        onChange={onChange}
        options={accountChoices(sources, 'disponibles', theme)}
      />
    </Card>
  )
}
