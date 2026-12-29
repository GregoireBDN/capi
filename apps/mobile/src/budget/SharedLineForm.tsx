import { Check, Pencil } from 'lucide-react-native'
import { View } from 'react-native'
import { planSince } from '@capi/shared/budget-plan'
import { PlannedAmount } from '#/amount/PlannedAmount'
import { haptic } from '#/lib/haptics'
import { CATEGORY_ICON_NAMES, categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { PanelPage } from './PanelPage'

export const LINE_NAME_MAX = 40
const STEP_CENTS = 5000
const BADGE = 72
const FIGURE = { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 }

export interface LineDraft {
  name: string
  icon: string
  /** As typed. */
  amount: string
}

/**
 * A shared line's name, icon and target, adding one or changing it: the big
 * badge with its pencil opens the icons, the name sits beside it (the
 * owner's rule, #1260), the target is the form's big figure (#1265).
 */
export function SharedLineForm({
  draft,
  month,
  color,
  spentCents,
  existing,
  errors,
  failure,
  back,
  onChange,
  onIcon,
}: {
  draft: LineDraft
  /** The month the line, or its new target, starts. */
  month: string
  color: string | null
  /** Spent by both in the month; null for a new line. */
  spentCents: number | null
  existing: boolean
  /** What is wrong, once « Enregistrer » was pressed. */
  errors: { name: string | null; amount: string | null }
  failure: string | null
  back?: { label: string; onPress: () => void }
  onChange: (change: Partial<LineDraft>) => void
  onIcon: () => void
}) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  return (
    <PanelPage
      title={existing ? 'Modifier la ligne' : 'Nouvelle ligne'}
      back={back}
      foot={existing ? 250 : 150}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Press
          sink={0.94}
          accessibilityLabel="Changer l’icône"
          onPress={() => {
            haptic.open()
            onIcon()
          }}
        >
          <Disc
            icon={categoryIcon(draft.icon)}
            color={tone}
            solid
            size={BADGE}
          />
          <View
            style={{
              position: 'absolute',
              right: -4,
              bottom: -4,
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <Pencil size={15} color={theme.primary} strokeWidth={2.4} />
          </View>
        </Press>
        <View style={{ flex: 1, gap: 4 }}>
          <Card style={{ borderRadius: 20, paddingHorizontal: 16 }}>
            <TextInput
              accessibilityLabel="Nom de la ligne"
              value={draft.name}
              maxLength={LINE_NAME_MAX}
              placeholder="Courses"
              placeholderTextColor={theme.muted}
              autoFocus={!existing}
              returnKeyType="done"
              maxFontSizeMultiplier={LARGEST_TEXT}
              selectionColor={theme.primary}
              onChangeText={(name) => onChange({ name })}
              style={{
                height: 56,
                padding: 0,
                fontFamily: face(600),
                fontSize: 20,
                color: theme.foreground,
              }}
            />
          </Card>
          {errors.name && (
            <T
              size={15.5}
              color={theme.destructive}
              accessibilityLiveRegion="polite"
              style={{ paddingLeft: 16 }}
            >
              {errors.name}
            </T>
          )}
        </View>
      </View>
      <Card style={FIGURE}>
        <PlannedAmount
          label="Objectif par mois"
          value={draft.amount}
          stepCents={STEP_CENTS}
          doneCents={spentCents}
          color={tone}
          error={errors.amount}
          autoFocus={false}
          onChange={(amount) => onChange({ amount })}
        />
      </Card>
      <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
        {`Pour vous deux, ${planSince(month)}`}
      </T>
      {failure && (
        <T
          size={16.5}
          color={theme.destructive}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {failure}
        </T>
      )}
    </PanelPage>
  )
}

const DISC = 52

/** Every icon as a grid of solid discs; the one worn is ticked. */
export function IconPage({
  value,
  color,
  back,
  onPick,
}: {
  value: string
  color: string | null
  back: { label: string; onPress: () => void }
  onPick: (icon: string) => void
}) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  return (
    <PanelPage title="Icône" back={back}>
      <View
        accessibilityRole="radiogroup"
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          rowGap: 12,
          columnGap: 8,
        }}
      >
        {CATEGORY_ICON_NAMES.map((name) => {
          const chosen = name === value
          return (
            <Press
              key={name}
              sink={0.9}
              accessibilityRole="radio"
              accessibilityLabel={name.replaceAll('-', ' ')}
              accessibilityState={{ checked: chosen }}
              onPress={() => {
                haptic.choice()
                onPick(name)
              }}
            >
              <Disc icon={categoryIcon(name)} color={tone} solid size={DISC} />
              {chosen && (
                <View
                  style={{
                    position: 'absolute',
                    right: -3,
                    bottom: -3,
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: theme.card,
                  }}
                >
                  <Check size={14} color={theme.primary} strokeWidth={3} />
                </View>
              )}
            </Press>
          )
        })}
      </View>
    </PanelPage>
  )
}
