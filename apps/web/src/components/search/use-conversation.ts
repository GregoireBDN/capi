import { useReducer } from 'react'
import {
  isAsking,
  lastSubject,
  nextTurn,
  talk,
} from '@capi/shared/conversation'
import type { Asking, Turn } from '@capi/shared/conversation'
import { assistantControllerAsk } from '#/api/sdk.gen'
import type { AssistantReplyDto } from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

export type CapiAsking = Asking<AssistantReplyDto>
export type CapiTurn = Turn<AssistantReplyDto>

const NONE: readonly CapiTurn[] = []

/**
 * The conversation of the open panel (#1670). It goes with the panel:
 * nothing asked or answered is kept, here nor on the server.
 */
export function useConversation() {
  const [turns, tell] = useReducer(talk<AssistantReplyDto>, NONE)

  async function ask(asking: CapiAsking): Promise<void> {
    const turn = nextTurn(turns, asking)
    tell({ type: 'ask', turn })
    try {
      const reply = await unwrap(
        assistantControllerAsk({
          body: {
            question: turn.question,
            intent: turn.choice?.intent,
            previous: lastSubject(turns),
          },
          throwOnError: false,
        }),
      )
      tell({ type: 'answer', id: turn.id, reply })
    } catch {
      tell({ type: 'fail', id: turn.id })
    }
  }

  return { turns, ask, asking: isAsking(turns) }
}
