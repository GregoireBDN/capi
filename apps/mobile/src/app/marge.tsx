import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Minus, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import {
  draftOf,
  linesCents,
  MARGIN_MAX_BP,
  marginCents,
  stepMargin,
} from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { envelopeQuery, saveEstimate } from '#/envelopes/queries'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { RoundKey } from '#/ui/RoundKey'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

/**
 * « Marge » of an envelope's estimate (#940), a half panel: − / + by 5 %,
 * up to 50 %, with what it adds and the target it makes; 0 % = no margin.
 */
export default function MarginPanel() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const detail = useQuery(envelopeQuery(id))
  return (
    <Sheet>
      {detail.data ? (
        <Margin envelope={detail.data} />
      ) : (
        detail.isError && (
          <LoadError
            error={detail.error}
            busy={detail.isFetching}
            onRetry={() => void detail.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Margin({ envelope }: { envelope: EnvelopeDetailDto }) {
  const theme = useTheme()
  const draft = draftOf(envelope.estimate)
  const stored = envelope.estimate?.marginBp ?? 0
  const [bp, setBp] = useState(stored)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const letGo = useUnsaved(bp !== stored && !busy)
  const next = { ...draft, marginBp: bp === 0 ? null : bp }
  const margin = marginCents(next)
  const move = (direction: 1 | -1) => {
    haptic.key()
    setBp(stepMargin(bp, direction))
  }

  async function save() {
    setBusy(true)
    setFailure(undefined)
    try {
      await saveEstimate(envelope.id, next)
      haptic.done()
      toast({ text: 'Marge enregistrée' })
      letGo()
      router.back()
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
      setBusy(false)
    }
  }

  return (
    <>
      <PanelPage title="Marge" foot={110}>
        <Card style={{ gap: 2, paddingHorizontal: 12, paddingVertical: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <RoundKey
              kind="band"
              label="Moins 5 %"
              icon={Minus}
              disabled={bp <= 0}
              onPress={() => move(-1)}
            />
            <T
              size={50}
              weight="figure"
              maxFontSizeMultiplier={1}
              accessibilityLiveRegion="polite"
              style={{ flex: 1, textAlign: 'center' }}
            >
              {bp / 100} %
            </T>
            <RoundKey
              kind="band"
              label="Plus 5 %"
              icon={Plus}
              disabled={bp >= MARGIN_MAX_BP}
              onPress={() => move(1)}
            />
          </View>
          <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
            + {formatWholeEuros(margin)} · objectif{' '}
            {formatWholeEuros(linesCents(draft) + margin)}
          </T>
        </Card>
      </PanelPage>
      <SaveDock
        onSave={() => void save()}
        busy={busy}
        disabled={bp === stored}
        above={
          failure && (
            <T
              size={16.5}
              color={theme.destructive}
              accessibilityLiveRegion="polite"
              style={{ textAlign: 'center' }}
            >
              {failure}
            </T>
          )
        }
      />
    </>
  )
}
