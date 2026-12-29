import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { router } from 'expo-router'
import { useState } from 'react'
import { Keyboard, View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { afterInvestmentChanged } from './queries'

/** An amount in euros typed big, the first thing of its panel (#1279). */
export function BigAmount({
  label,
  value,
  onChange,
  autoFocus = false,
}: {
  /** « Montant net », for VoiceOver. */
  label: string
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        gap: 10,
        paddingVertical: 8,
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
        color={theme.foreground}
        autoFocus={autoFocus}
        maxCents={LARGE_AMOUNT_CENTS}
      />
      <T
        size={48}
        weight="figure"
        color={theme.muted}
        maxFontSizeMultiplier={1}
      >
        €
      </T>
    </View>
  )
}

/**
 * One save of an investment panel: the keys go busy, the figures are read
 * again, a toast says what was done (with « Annuler » when it can be taken
 * back), then the panel closes or turns back. A refusal stays in the panel.
 */
export function useSave(onDone: () => void = () => router.back()) {
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  async function run(
    change: () => Promise<unknown>,
    said: string,
    undo?: () => Promise<unknown>,
  ) {
    if (busy) return
    setBusy(true)
    setRefusal(null)
    try {
      await change()
      haptic.done()
      void afterInvestmentChanged()
      toast({
        text: said,
        action: undo && {
          label: 'Annuler',
          run: () =>
            void undo()
              .then(afterInvestmentChanged)
              .catch((failure: unknown) =>
                toast({ text: saveFailure(failure) }),
              ),
        },
      })
      Keyboard.dismiss()
      setBusy(false)
      onDone()
    } catch (failure) {
      haptic.refused()
      setRefusal(saveFailure(failure))
      setBusy(false)
    }
  }
  return { busy, refusal, run }
}
