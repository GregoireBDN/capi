import { Minus, Plus } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import {
  draftOf,
  MARGIN_MAX_BP,
  marginCents,
  stepMargin,
} from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import type { EnvelopeEstimateDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Hatch } from '#/ui/Hatch'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { saveEstimate } from './queries'

const HEIGHT = 64
const DISC = 36
/** After the last tap on − / +, how long before the margin is saved. */
const SAVE_AFTER_MS = 500
/** Under this width the hatched disc goes: the name keeps its room. */
const NARROW = 380

/**
 * The margin tapped on the page: shown at once, saved once the taps stop
 * (and when the page is left before that). A refused save is said and the
 * stored margin shows again.
 */
function useMargin(envelopeId: string, estimate: EnvelopeEstimateDto) {
  const stored = estimate.marginBp ?? 0
  /** What was tapped and is not saved yet; null, the stored margin. */
  const [tapped, setTapped] = useState<number | null>(null)
  const waiting = useRef<{
    timer: ReturnType<typeof setTimeout>
    send: () => void
  } | null>(null)
  const latest = useRef(estimate)
  latest.current = estimate

  async function send(bp: number) {
    waiting.current = null
    try {
      await saveEstimate(envelopeId, {
        ...draftOf(latest.current),
        marginBp: bp === 0 ? null : bp,
      })
      haptic.done()
    } catch (problem) {
      haptic.refused()
      toast({ text: saveFailure(problem) })
    }
    setTapped((current) => (current === bp ? null : current))
  }
  function step(direction: 1 | -1) {
    haptic.key()
    const bp = stepMargin(tapped ?? stored, direction)
    setTapped(bp)
    if (waiting.current) clearTimeout(waiting.current.timer)
    const run = () => void send(bp)
    waiting.current = { timer: setTimeout(run, SAVE_AFTER_MS), send: run }
  }
  useEffect(
    () => () => {
      if (!waiting.current) return
      clearTimeout(waiting.current.timer)
      waiting.current.send()
    },
    [],
  )
  return { bp: tapped ?? stored, step }
}

/**
 * « Marge » on the envelope's page (#1273, like the web's `MarginCard`):
 * hatched last under the lines, what it adds under its name, − / + by 5 %
 * up to 50 %; 0 % = no margin. No panel and no « Enregistrer »: a tap is
 * kept.
 */
export function Margin({
  envelopeId,
  estimate,
}: {
  envelopeId: string
  estimate: EnvelopeEstimateDto
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const { bp, step } = useMargin(envelopeId, estimate)
  const cents = marginCents({ ...draftOf(estimate), marginBp: bp })
  return (
    <Card style={{ borderRadius: 30 }}>
      <View
        accessibilityLabel={`Marge, ${bp / 100} %, ${formatWholeEuros(cents)}`}
        style={{
          minHeight: HEIGHT,
          gap: 10,
          paddingVertical: 10,
          paddingLeft: 14,
          paddingRight: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {width >= NARROW && (
          <View
            style={{
              width: DISC,
              height: DISC,
              borderRadius: DISC / 2,
              overflow: 'hidden',
              backgroundColor: theme.control,
            }}
          >
            <Hatch color={theme.muted} height={DISC} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={18} color={theme.muted} numberOfLines={1}>
            Marge
          </T>
          <T
            size={15}
            color={theme.muted}
            tabular
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            + {formatWholeEuros(cents)}
          </T>
        </View>
        <RoundKey
          kind="band"
          label="Marge, moins 5 %"
          icon={Minus}
          disabled={bp <= 0}
          onPress={() => step(-1)}
        />
        <T
          size={19}
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          accessibilityLiveRegion="polite"
          style={{ width: 58, textAlign: 'center' }}
        >
          {bp / 100} %
        </T>
        <RoundKey
          kind="band"
          label="Marge, plus 5 %"
          icon={Plus}
          disabled={bp >= MARGIN_MAX_BP}
          onPress={() => step(1)}
        />
      </View>
    </Card>
  )
}
