import { useReducer } from 'react'
import { converse, givenTurn, isAsking, talk } from '@capi/shared/conversation'
import type { Asking, Turn } from '@capi/shared/conversation'
import { assistantControllerAsk } from '#/api/sdk.gen'
import type { AssistantReplyDto } from '#/api/types.gen'
import { addedOf } from '#/components/filing'
import type { Added } from '#/components/filing'
import { unwrap } from '#/lib/queries'

export type CapiAsking = Asking<AssistantReplyDto>
export type CapiTurn = Turn<AssistantReplyDto, Added>

const NONE: readonly CapiTurn[] = []

/**
 * The conversation of the open panel (#1670). It goes with the panel:
 * nothing asked or answered is kept, here nor on the server.
 */
export function useConversation() {
  const [turns, tell] = useReducer(talk<AssistantReplyDto, Added>, NONE)
  const ask = (asking: CapiAsking) =>
    converse({
      turns,
      asking,
      tell,
      send: (body) =>
        unwrap(assistantControllerAsk({ body, throwOnError: false })),
    })
  /** Files in the place of a question (#1676): only looked at. */
  const give = (files: readonly File[]) => {
    if (files.length > 0)
      tell({ type: 'ask', turn: givenTurn(turns, files.map(addedOf)) })
  }
  const restart = () => tell({ type: 'restart' })
  /** What a turn prepared was saved: `page` has it. */
  const saved = ({ id }: CapiTurn, page: string) =>
    tell({ type: 'saved', id, page })
  return { turns, ask, give, restart, saved, asking: isAsking(turns) }
}
