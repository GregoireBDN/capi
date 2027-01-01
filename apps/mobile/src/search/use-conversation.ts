import { useEffect, useMemo, useReducer, useRef } from 'react'
import { converse, givenTurn, isAsking, talk } from '@capi/shared/conversation'
import type { Asking, Turn } from '@capi/shared/conversation'
import { givenName } from '@capi/shared/given-files'
import { assistantControllerAsk } from '#/api/sdk.gen'
import type { AssistantReplyDto } from '#/api/types.gen'
import type { Added } from '#/filing/look'
import { useHeldNames } from '#/lib/covering'
import { eraseCopy } from '#/lib/phone-folders'
import type { PickedFile } from '#/lib/pick-files'
import { dataOf } from '#/lib/queries'

export type CapiAsking = Asking<AssistantReplyDto>
export type CapiTurn = Turn<AssistantReplyDto, Added>

const NONE: readonly CapiTurn[] = []

/** What was asked, and the names answered: a tester's picture covers them. */
const namesOf = ({ question, reply, learnt, given }: CapiTurn) => ({
  text: question,
  files: given?.map(({ file }) => ({ name: givenName(file) })),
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

let given = 0

/**
 * The copies the iPhone's pickers hand over: those « Ranger » did not take
 * leave the phone with the conversation.
 */
function useCopies() {
  const held = useRef<PickedFile[]>([])
  const erase = () => held.current.splice(0).forEach(eraseCopy)
  useEffect(() => () => erase(), [])
  const hold = (files: readonly PickedFile[]): Added[] => {
    held.current.push(...files)
    return files.map((file) => ({ key: `donne-${(given += 1)}`, file }))
  }
  return { hold, erase }
}

/**
 * The conversation of the open panel (#1670). It goes with the panel:
 * nothing asked or answered is kept, on the phone nor on the server.
 */
export function useConversation() {
  const [turns, tell] = useReducer(talk<AssistantReplyDto, Added>, NONE)
  useHeldNames(useMemo(() => turns.map(namesOf), [turns]))
  const ask = (asking: CapiAsking) =>
    converse({
      turns,
      asking,
      tell,
      send: (body) => dataOf(assistantControllerAsk<true>({ body })),
    })
  const copies = useCopies()
  /** Files in the place of a question (#1676): only looked at. */
  const give = (files: readonly PickedFile[]) => {
    if (files.length > 0)
      tell({ type: 'ask', turn: givenTurn(turns, copies.hold(files)) })
  }
  const restart = () => {
    copies.erase()
    tell({ type: 'restart' })
  }
  /** What a turn prepared was saved: `page` has it. */
  const saved = ({ id }: CapiTurn, page: string) =>
    tell({ type: 'saved', id, page })
  return { turns, ask, give, restart, saved, asking: isAsking(turns) }
}
