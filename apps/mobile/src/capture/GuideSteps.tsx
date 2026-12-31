import { CAPTURE_WORDS, stepHeard } from '@capi/shared/capture-setup'
import type { SetupGuide, SetupStep } from '@capi/shared/capture-setup'
import { Check, Copy } from 'lucide-react-native'
import { Fragment, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { copyText } from '#/lib/copy-text'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { TALL } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { InstallStep } from './InstallStep'
import type { Install } from './InstallStep'
import { PhoneScreen, ScreenApp } from './PhoneScreen'
import { SETUP_ICONS } from './setup-icons'

/*
 * The steps of a way, one a screen (#1781, the owner's « Dans la page »,
 * 2026-12-30; the web's `GuideSteps`): numbered rounds linked by a line on
 * top, the step in a white card, the words to tap in Raccourcis as solid
 * blue chips. He had found the pale chips and grey verbs hard to read.
 */

const ROUND = 30
/** Between the rounds and the card. */
const GAP = 18
/** What a panel holds around the card: its top, the rounds, the keys. */
const AROUND = 242
/** On a small screen the card keeps this, and the panel scrolls. */
const LEAST = 330

/** A step's card fills the panel, whatever the step (his ask, 2026-12-30). */
const useCardHeight = (rounds: boolean) =>
  Math.max(
    LEAST,
    Math.round(useWindowDimensions().height * TALL) -
      AROUND +
      (rounds ? 0 : ROUND + GAP),
  )

/** A word to find and tap in Raccourcis. */
function Chip({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        borderRadius: 999,
        minHeight: 32,
        justifyContent: 'center',
        paddingHorizontal: 13,
        backgroundColor: theme.primary,
      }}
    >
      <T size={16} weight={600} color={theme.onPrimary}>
        {children}
      </T>
    </View>
  )
}

/** Where one is: a round per step, those done ticked, a tap goes to one. */
function Stepper({
  count,
  at,
  onAt,
}: {
  count: number
  at: number
  onAt: (at: number) => void
}) {
  const theme = useTheme()
  const faint = pale(theme.primary, theme.background, theme)
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <View
              style={{
                flex: 1,
                height: 4,
                borderRadius: 2,
                marginHorizontal: 6,
                backgroundColor: i <= at ? theme.primary : faint,
              }}
            />
          )}
          <Press
            hitSlop={8}
            accessibilityLabel={`Étape ${i + 1}`}
            accessibilityState={{ selected: i === at }}
            onPress={() => {
              haptic.key()
              onAt(i)
            }}
            style={{
              width: ROUND,
              height: ROUND,
              borderRadius: ROUND / 2,
              flexShrink: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: i <= at ? theme.primary : theme.card,
              boxShadow: i === at ? `0px 0px 0px 4px ${faint}` : theme.shadow,
            }}
          >
            {i < at ? (
              <Check size={15} strokeWidth={3.2} color={theme.onPrimary} />
            ) : (
              <T
                size={14}
                weight={700}
                color={i === at ? theme.onPrimary : theme.muted}
              >
                {String(i + 1)}
              </T>
            )}
          </Press>
        </Fragment>
      ))}
    </View>
  )
}

/** A verb, then what to tap: on one line when it fits. */
function Line({ verb, taps }: { verb: string; taps: readonly string[] }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        columnGap: 9,
        rowGap: 6,
      }}
    >
      <T size={17} weight={500}>
        {verb}
      </T>
      {taps.map((tap) => (
        <Chip key={tap}>{tap}</Chip>
      ))}
    </View>
  )
}

/**
 * « Copier », on the corner of the field the sentence is written in (the
 * owner's « La phrase dans l'écran », 2026-12-30).
 */
function CopyKey({ text }: { text: string }) {
  const theme = useTheme()
  const [copied, setCopied] = useState(false)
  const Icon = copied ? Check : Copy
  const label = copied ? CAPTURE_WORDS.copied : CAPTURE_WORDS.copy
  return (
    <Press
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => void copyText(text).then(setCopied)}
      style={{
        height: 38,
        borderRadius: 19,
        paddingHorizontal: 15,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: theme.primary,
        boxShadow: `0px 0px 0px 3px ${theme.background}`,
      }}
    >
      <Icon size={15} strokeWidth={2.6} color={theme.onPrimary} />
      <T
        size={14.5}
        weight={600}
        color={theme.onPrimary}
        maxFontSizeMultiplier={1}
      >
        {label}
      </T>
    </Press>
  )
}

/** One step: its icon, its few words, what to tap. */
function StepCard({
  step,
  heard,
  height,
}: {
  step: SetupStep
  heard: string
  height: number
}) {
  const theme = useTheme()
  // A drawn telephone is cut by the card: it stands on its foot, or hangs
  // from its top when what to tap is at the bottom of the screen.
  const low = step.screen?.foot !== undefined
  const phone = step.screen && (
    <PhoneScreen
      screen={step.screen}
      corner={step.describe && <CopyKey text={step.describe} />}
    />
  )
  return (
    <Card
      style={[
        {
          minHeight: height,
          padding: 18,
          gap: 13,
          alignItems: 'center',
          justifyContent: 'center',
        },
        step.screen && {
          paddingTop: low ? 0 : 18,
          paddingBottom: low ? 18 : 0,
          overflow: 'hidden',
          justifyContent: 'flex-start',
        },
      ]}
    >
      {low && phone}
      <View
        accessible
        accessibilityLabel={heard}
        style={{ alignItems: 'center', gap: 13 }}
      >
        {step.screen ? (
          <ScreenApp screen={step.screen} />
        ) : (
          <Disc
            icon={SETUP_ICONS[step.icon]}
            color={theme.primary}
            size={72}
            solid
          />
        )}
        <T size={24} weight={600} style={{ textAlign: 'center' }}>
          {step.say}
        </T>
      </View>
      {step.does.length > 0 && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ gap: 11, alignItems: 'center' }}
        >
          {step.does.map(({ verb, tap }) => (
            <Line key={tap} verb={verb} taps={[tap]} />
          ))}
        </View>
      )}
      {!low && phone}
    </Card>
  )
}

/**
 * A way's steps: `at` is the step shown; `install` the first one, done
 * right here (`InstallStep`), never in a second panel. « Retour » and
 * « Suivant » are the panel's own keys, docked at its foot.
 */
export function GuideSteps({
  guide,
  at,
  onAt,
  install,
}: {
  guide: SetupGuide
  at: number
  onAt: (at: number) => void
  install: Install
}) {
  const count = guide.steps.length
  const step = guide.steps[at]
  // Install, then ready: two steps need no rounds.
  const rounds = count > 2
  const height = useCardHeight(rounds)
  return (
    <View style={{ gap: GAP }}>
      {rounds && <Stepper count={count} at={at} onAt={onAt} />}
      {step.installs ? (
        <InstallStep install={install} file={step.installs} height={height} />
      ) : (
        <StepCard
          step={step}
          heard={stepHeard(step, at, count)}
          height={height}
        />
      )}
    </View>
  )
}
