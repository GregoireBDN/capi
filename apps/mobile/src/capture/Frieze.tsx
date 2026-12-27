import { View } from 'react-native'
import type { SetupStep } from '@capi/shared/capture-setup'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { SETUP_ICONS } from './setup-icons'

const DISC = 56
const GAP = 22

/** A word to find and tap in Raccourcis. */
function Chip({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        borderRadius: 999,
        paddingVertical: 3,
        paddingHorizontal: 11,
        backgroundColor: pale(theme.primary, theme.background, theme),
      }}
    >
      <T size={15} weight={600} color={theme.primary}>
        {children}
      </T>
    </View>
  )
}

/** The Texte action's box: one variable per line, numbered. */
function TextLines({ lines }: { lines: readonly string[] }) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 12, gap: 8 }}>
      {lines.map((line, index) => (
        <View
          key={line}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <T size={15} weight={600} color={theme.muted}>
            {String(index + 1)}
          </T>
          <Chip>{line}</Chip>
        </View>
      ))}
    </Card>
  )
}

/** What VoiceOver reads for a step: everything it holds, in order. */
const heard = (step: SetupStep, at: number) =>
  [
    `Étape ${at + 1} : ${step.say}`,
    ...step.does.map(({ verb, tap }) => `${verb} ${tap}`),
    ...(step.lines ?? []),
  ].join(', ')

/**
 * The steps to follow on the iPhone (#1018, the owner's « A · Frise »): a
 * line linking coloured discs, a few words each and the words to tap in
 * Raccourcis as blue chips, all on one panel.
 */
export function Frieze({ steps }: { steps: readonly SetupStep[] }) {
  const theme = useTheme()
  return (
    <View style={{ gap: GAP }}>
      {steps.map((step, at) => (
        <View
          key={step.say}
          accessible
          accessibilityLabel={heard(step, at)}
          style={{ flexDirection: 'row', gap: 14 }}
        >
          {at < steps.length - 1 && (
            <View
              style={{
                position: 'absolute',
                top: DISC,
                bottom: -GAP,
                left: DISC / 2 - 1,
                width: 2,
                backgroundColor: theme.track,
              }}
            />
          )}
          <Disc
            icon={SETUP_ICONS[step.icon]}
            color={theme[step.tone]}
            size={DISC}
            solid
          />
          <View style={{ flex: 1, gap: 8, paddingTop: 8 }}>
            <T size={18} weight={600}>
              {step.say}
            </T>
            {step.does.map(({ verb, tap }) => (
              <View
                key={tap}
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  columnGap: 8,
                  rowGap: 4,
                }}
              >
                <T size={16} color={theme.muted}>
                  {verb}
                </T>
                <Chip>{tap}</Chip>
              </View>
            ))}
            {step.lines && <TextLines lines={step.lines} />}
          </View>
        </View>
      ))}
    </View>
  )
}
