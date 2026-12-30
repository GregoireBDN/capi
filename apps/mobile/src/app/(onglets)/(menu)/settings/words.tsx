import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Quote, X } from 'lucide-react-native'
import { View } from 'react-native'
import { unbroken } from '@capi/shared/conversation'
import { NO_OWN_WORD, namedIn, wordMeans } from '@capi/shared/own-words'
import { ANSWER_TONE } from '@capi/shared/tones'
import type { AssistantWordDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { shopThing, useSearchEntries } from '#/search/entries'
import {
  forgetWord,
  learnWord,
  useNameables,
  wordsQuery,
} from '#/search/own-words'
import { SETTING_ICONS } from '#/settings/setting-pages'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { toast, toastFailed } from '#/ui/Toast'
import { radii } from '#/lib/tokens'

/**
 * Réglages › Mes mots (#1712): the words the user taught Capi, what each
 * names, ✕ to take one back. They are taught in the conversation only.
 */
export default function Words() {
  const theme = useTheme()
  const words = useQuery(wordsQuery)
  const things = useNameables(useSearchEntries())
  const forget = useForget()
  if (words.isError && !words.data)
    return (
      <LoadError
        error={words.error}
        busy={words.isFetching}
        onRetry={() => void words.refetch()}
      />
    )
  const items = words.data?.items
  return (
    <Screen>
      <PageHeader
        title="Mes mots"
        icon={SETTING_ICONS.words}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {!items && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {items?.length === 0 && (
        <EmptyState
          icon={Quote}
          title={NO_OWN_WORD.title}
          note={NO_OWN_WORD.note}
        >
          <Button
            label={NO_OWN_WORD.ask}
            onPress={() => {
              haptic.open()
              router.push('/rechercher')
            }}
          />
        </EmptyState>
      )}
      {items && items.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {items.map((word) => (
            <Row
              key={word.id}
              leading={
                (
                  namedIn(things, word) ??
                  shopThing(word.name, theme[ANSWER_TONE])
                ).mark
              }
              title={unbroken(`« ${word.word} »`)}
              subtitle={wordMeans(word)}
              trailing={
                <RoundKey
                  kind="band"
                  icon={X}
                  label={`Oublier « ${word.word} »`}
                  onPress={() => forget(word)}
                />
              }
            />
          ))}
        </Card>
      )}
    </Screen>
  )
}

/** Gone at once, « Annuler » on the toast teaches it again. */
function useForget() {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: wordsQuery.queryKey })
  const failed = (problem: unknown) => {
    haptic.refused()
    toastFailed(saveFailure(problem))
  }
  const forget = useMutation({
    mutationFn: ({ id }: AssistantWordDto) => forgetWord(id),
    onSuccess: (_, { word, kind, thing: id }) => {
      haptic.done()
      const undo = () =>
        learnWord(word, { kind, id, name: id }).then(refresh).catch(failed)
      toast({
        text: `Mot oublié · ${word}`,
        action: { label: 'Annuler', run: () => void undo() },
      })
    },
    onError: failed,
    onSettled: refresh,
  })
  return forget.mutate
}
