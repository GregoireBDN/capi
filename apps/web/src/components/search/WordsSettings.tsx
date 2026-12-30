import { Button, Card, CardContent, EmptyState, Skeleton } from '@capi/ui'
import { unbroken } from '@capi/shared/conversation'
import { NO_OWN_WORD, namedIn, wordMeans } from '@capi/shared/own-words'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QuoteIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AssistantWordDto } from '#/api/types.gen'
import { setSearchOpen } from '#/lib/search-open'
import { toast } from '#/lib/toast'
import { MARK } from './AnswerBubble'
import { shopThing, useSearchEntries } from './entries'
import { forgetWord, learnWord, useNameables, wordsQuery } from './own-words'

/**
 * Réglages › Mes mots (#1712): the words the user taught Capi, what each
 * names, ✕ to take one back. They are taught in the conversation only.
 */
export function WordsSettings() {
  const words = useQuery(wordsQuery)
  const things = useNameables(useSearchEntries())
  const forget = useForget()

  if (words.isPending) return <Skeleton className="h-40 w-full rounded-xl" />
  const items = words.data?.items ?? []
  if (items.length === 0)
    return (
      <EmptyState
        icon={<QuoteIcon />}
        title={NO_OWN_WORD.title}
        note={NO_OWN_WORD.note}
        actions={
          <Button type="button" onClick={() => setSearchOpen(true)}>
            {NO_OWN_WORD.ask}
          </Button>
        }
      />
    )
  return (
    <Card size="sm">
      <CardContent>
        <ul>
          {items.map((word) => (
            <WordRow
              key={word.id}
              word={word}
              mark={(namedIn(things, word) ?? shopThing(word.name)).mark}
              onForget={() => forget(word)}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function WordRow({
  word,
  mark,
  onForget,
}: {
  word: AssistantWordDto
  mark: ReactNode
  onForget: () => void
}) {
  return (
    <li className="flex min-h-[64px] items-center gap-[12px]">
      <span aria-hidden className={MARK}>
        {mark}
      </span>
      <span className="min-w-0 flex-1 leading-snug break-words">
        <span className="block text-[17px] font-medium">
          {unbroken(`« ${word.word} »`)}
        </span>
        <span className="text-muted-foreground block text-[15px]">
          {wordMeans(word)}
        </span>
      </span>
      <button
        type="button"
        aria-label={`Oublier « ${word.word} »`}
        onClick={onForget}
        className="touch-hitbox bg-muted text-muted-foreground hover:bg-destructive/12 hover:text-destructive focus-visible:ring-ring/50 relative grid size-7 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] [&_svg]:size-4"
      >
        <XIcon aria-hidden />
      </button>
    </li>
  )
}

/** Gone at once, « Annuler » on the toast teaches it again. */
function useForget() {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: wordsQuery.queryKey })
  const forget = useMutation({
    mutationFn: ({ id }: AssistantWordDto) => forgetWord(id),
    onSuccess: (_, { word, kind, thing: id }) => {
      const undo = () =>
        learnWord(word, { kind, id, name: id })
          .then(refresh)
          .catch(() => toast.error('Mot pas retenu, réessayez'))
      toast.success(`Mot oublié · ${word}`, {
        action: { label: 'Annuler', onClick: () => void undo() },
      })
    },
    onError: () => toast.error('Mot pas oublié, réessayez'),
    onSettled: refresh,
  })
  return forget.mutate
}
