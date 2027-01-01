import { useMemo, useReducer } from 'react'
import { converse, isAsking, talk } from '@capi/shared/conversation'
import type { Asking, Turn } from '@capi/shared/conversation'
import { assistantControllerAsk } from '#/api/sdk.gen'
import type { AssistantReplyDto } from '#/api/types.gen'
import { useHeldNames } from '#/lib/covering'
import { dataOf } from '#/lib/queries'

export type CapiAsking = Asking<AssistantReplyDto>
export type CapiTurn = Turn<AssistantReplyDto>

const NONE: readonly CapiTurn[] = []

/** What was asked, and the names answered: a tester's picture covers them. */
const namesOf = ({ question, reply, learnt }: CapiTurn) => ({
  text: question,
  word: learnt?.word ?? reply?.read.unknown,
  name: reply?.about?.sought,
  title: reply?.title,
  names: reply?.rows.map(({ name }) => ({ name })),
  prepared: reply?.prepared && {
    name: reply.prepared.name,
    label: reply.prepared.label,
    account: { name: reply.prepared.accountName },
    car: { name: reply.prepared.carName },
    note: reply.prepared.note,
    categories: [reply.prepared.categoryName, reply.prepared.beforeName].map(
      (name) => ({ name }),
    ),
    shares: reply.prepared.shares.map(({ name }) => ({ name })),
  },
})

/**
 * The conversation of the open panel (#1670). It goes with the panel:
 * nothing asked or answered is kept, on the phone nor on the server.
 */
export function useConversation() {
  const [turns, tell] = useReducer(talk<AssistantReplyDto>, NONE)
  useHeldNames(useMemo(() => turns.map(namesOf), [turns]))
  const ask = (asking: CapiAsking) =>
    converse({
      turns,
      asking,
      tell,
      send: (body) => dataOf(assistantControllerAsk<true>({ body })),
    })
  const restart = () => tell({ type: 'restart' })
  /** What a turn prepared was saved: `page` has it. */
  const saved = ({ id }: CapiTurn, page: string) =>
    tell({ type: 'saved', id, page })
  return { turns, ask, restart, saved, asking: isAsking(turns) }
}
