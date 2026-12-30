import { useMutation } from '@tanstack/react-query'
import type { FeedbackKind } from '@capi/shared/feedback'
import { usageScreenOf } from '@capi/shared/usage'
import { feedbackControllerSend } from '#/api'
import { toast } from '#/lib/toast'
import { usagePlatform } from '#/lib/usage'
import { coveredJpeg } from './picture-strokes'
import type { Stroke } from './picture-strokes'

const SYSTEMS = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Mac/, 'Mac'],
  [/Windows/, 'Windows'],
  [/Linux/, 'Linux'],
] as const
const BROWSERS = [
  [/Edg/, 'Edge'],
  [/Firefox|FxiOS/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
] as const

/** « iPhone, Safari, 390x844 »: enough to see the same page again. */
export function deviceWords(agent: string, width: number, height: number) {
  const named = [SYSTEMS, BROWSERS].map(
    (names) => names.find(([mark]) => mark.test(agent))?.[1],
  )
  return [...named, `${width}x${height}`].filter(Boolean).join(', ')
}

export interface FeedbackDraft {
  kind: FeedbackKind
  text: string
  picture: HTMLCanvasElement | null
  strokes: readonly Stroke[]
}

export function useSendFeedback(onSent: () => void) {
  return useMutation({
    mutationFn: async ({ kind, text, picture, strokes }: FeedbackDraft) => {
      // A missed question is about no page: the conversation is over any.
      const screen =
        kind === 'answer' ? null : usageScreenOf(window.location.pathname)
      await feedbackControllerSend({
        throwOnError: true,
        body: {
          kind,
          text: text.trim(),
          picture: picture ? coveredJpeg(picture, strokes) : undefined,
          screen: screen ?? undefined,
          platform: usagePlatform(),
          device: deviceWords(
            navigator.userAgent,
            window.innerWidth,
            window.innerHeight,
          ),
        },
      })
    },
    onSuccess: () => {
      toast.success('Merci, c’est envoyé')
      onSent()
    },
  })
}
