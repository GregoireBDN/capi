import { formatSignedWholeEuros } from '@capi/shared/money'
import {
  AFTER_TITLES,
  afterSteps,
  placementsDelta,
} from '@capi/shared/sync-all'
import type { PlacementChange } from '@capi/shared/sync-all'
import { router } from 'expo-router'
import { ArrowRight, Check, CircleCheck, TrendingUp } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { endRun, useRun } from '#/statements/run'
import { RunSteps } from '#/statements/RunSteps'
import { Amount } from '#/ui/Amount'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const ICONS = { unchanged: CircleCheck, placements: TrendingUp }

/** The accounts read that had nothing new, a ✓ each. */
function Unchanged({ names }: { names: string[] }) {
  const theme = useTheme()
  return (
    <Card style={{ paddingVertical: 4 }}>
      {names.map((name, index) => (
        <View
          key={index}
          accessible
          accessibilityLabel={`${name}, à jour`}
          style={{
            minHeight: 58,
            gap: 13,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </T>
          <Check size={22} color={theme.good} />
        </View>
      ))}
    </Card>
  )
}

const deltaTone = (cents: number) =>
  cents > 0 ? 'good' : cents < 0 ? 'bad' : 'plain'

const deltaColor = (cents: number, theme: Theme) =>
  cents > 0 ? theme.good : cents < 0 ? theme.bad : theme.muted

/** What the placements read are worth, and how far they moved. */
function Placements({ placements }: { placements: PlacementChange[] }) {
  const theme = useTheme()
  const delta = placementsDelta(placements)
  return (
    <>
      <BigFigure
        label="Depuis la dernière synchro"
        value={formatSignedWholeEuros(delta)}
        tone={deltaTone(delta)}
      />
      <Card style={{ paddingVertical: 4 }}>
        {placements.map(({ name, valueCents, deltaCents }, index) => (
          <Row
            key={index}
            title={name}
            amount={<Amount cents={valueCents} sign="none" />}
            note={
              <T
                size={16.5}
                weight={600}
                tabular
                color={deltaColor(deltaCents, theme)}
              >
                {formatSignedWholeEuros(deltaCents)}
              </T>
            }
          />
        ))}
      </Card>
    </>
  )
}

/** Back to the home screen, which the read started from. */
function home() {
  endRun()
  router.dismissTo('/')
}

/**
 * `/import/summary`: the last steps of a read of everything connected
 * (#1478, the owner, 2026-12-26), after its statements: one step for all
 * the accounts that had nothing new, one for how the placements moved since
 * their last read. Kept for the session only: opened without a read, back
 * to the home screen.
 */
export default function SyncSummary() {
  const run = useRun()
  const [at, setAt] = useState(0)
  const steps = run.sync ? afterSteps(run.sync.after) : []
  const kind = steps.at(at)
  useEffect(() => {
    if (!kind) home()
  }, [kind])
  if (!run.sync || !kind) return null

  const { statements, after } = run.sync
  const last = at === steps.length - 1
  return (
    <Screen>
      <PageHeader title={AFTER_TITLES[kind]} icon={ICONS[kind]} />
      <RunSteps at={statements + at + 1} total={statements + steps.length} />
      {kind === 'unchanged' ? (
        <Unchanged names={after.unchanged} />
      ) : (
        <Placements placements={after.placements} />
      )}
      <Button
        icon={last ? Check : ArrowRight}
        label={last ? 'Terminé' : 'Suivant'}
        onPress={() => {
          haptic.open()
          if (last) home()
          else setAt(at + 1)
        }}
      />
    </Screen>
  )
}
