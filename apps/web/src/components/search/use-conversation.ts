import { useReducer } from 'react'
import { converse, isAsking, talk } from '@capi/shared/conversation'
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
  const ask = (asking: CapiAsking) =>
    converse({
      turns,
      asking,
      tell,
      send: (body) =>
        unwrap(assistantControllerAsk({ body, throwOnError: false })),
    })
  const restart = () => tell({ type: 'restart' })
  /** What a turn prepared was saved: `page` has it. */
  const saved = ({ id }: CapiTurn, page: string) =>
    tell({ type: 'saved', id, page })
  return { turns, ask, restart, saved, asking: isAsking(turns) }
}
