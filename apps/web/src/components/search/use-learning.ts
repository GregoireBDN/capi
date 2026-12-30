import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { askedAfter } from '@capi/shared/conversation-words'
import { toast } from '#/lib/toast'
import { forgetWord, learnWord, wordsQuery } from './own-words'
import type { Nameable } from './own-words'
import type { CapiAsking, CapiTurn } from './use-conversation'

/** A word of a question, and the question to ask again once it is known. */
interface Learning {
  word: string
  turn: CapiTurn
}

/**
 * The user says what a word of theirs means (#1712), then the same question
 * is asked again in its place; undone, it is asked as before.
 */
export function useLearning(onAsk: (asking: CapiAsking) => void) {
  const queryClient = useQueryClient()
  const [learning, setLearning] = useState<Learning | null>(null)
  const onSettled = () =>
    void queryClient.invalidateQueries({ queryKey: wordsQuery.queryKey })
  const learn = useMutation({
    mutationFn: ({ word, item }: { word: string; item: Nameable }) =>
      learnWord(word, item),
    onError: () => toast.error('Mot pas retenu, réessayez'),
    onSettled,
  })
  const forget = useMutation({
    mutationFn: forgetWord,
    onError: () => toast.error('Mot pas oublié, réessayez'),
    onSettled,
  })

  return {
    learning,
    /** Opens the page where it is picked. */
    start: (turn: CapiTurn) => {
      const word = turn.reply?.read.unknown
      if (word) setLearning({ word, turn })
    },
    leave: () => setLearning(null),
    pick: (item: Nameable) => {
      if (!learning || learn.isPending) return
      const { word, turn } = learning
      learn.mutate(
        { word, item },
        {
          onSuccess: ({ id, name }) => {
            setLearning(null)
            onAsk(askedAfter(turn, { id, word, name }))
          },
        },
      )
    },
    undo: (turn: CapiTurn) => {
      if (!turn.learnt || forget.isPending) return
      forget.mutate(turn.learnt.id, {
        onSuccess: () => onAsk(askedAfter(turn, null)),
      })
    },
  }
}
