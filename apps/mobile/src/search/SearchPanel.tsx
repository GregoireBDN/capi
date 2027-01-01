import { router } from 'expo-router'
import { useMemo, useRef, useState } from 'react'
import { Keyboard, ScrollView, View } from 'react-native'
import type { LayoutRectangle, ScrollViewInstance } from 'react-native'
import { monthOf } from '@capi/shared/calendar'
import {
  operationsOf,
  periodSearch,
  pillsAfter,
  saidBy,
} from '@capi/shared/conversation'
import type { Changeable } from '@capi/shared/conversation'
import { changesOf } from '@capi/shared/conversation-words'
import { ANSWER_TONE } from '@capi/shared/tones'
import { missedQuestion } from '@capi/shared/wrong-answer'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { WrongAnswerPage } from '#/feedback/WrongAnswerPage'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'
import { useTheme } from '#/lib/theme'
import { setSearch } from '#/operations/search'
import { T } from '#/ui/T'
import type { BubbleKeys } from './AnswerBubble'
import { AskDock } from './AskDock'
import { PILL } from '#/ui/FieldPill'
import { AskField } from './AskField'
import { AskPill, PillLine } from './AskPills'
import { Conversation } from './Conversation'
import { shopThing, useSearchEntries } from './entries'
import type { SearchEntry } from './entries'
import { GivePills } from './GiveKeys'
import { keptThing, monthPanel } from './kept-things'
import { Mosaic } from './mosaic'
import { Results, useGroups } from './Results'
import { useConversation } from './use-conversation'
import type { CapiAsking, CapiTurn } from './use-conversation'
import { useDictation } from './use-dictation'
import { useLearning } from './use-learning'
import { useOperations } from './use-operations'
import { useReader } from './use-reader'
import { WordPage } from './WordPage'

const TOP = 28

/** Leaves the panel for a page, and what Opérations lists there. */
function leaveFor(href: SearchEntry['href'], operations?: TransactionsSearch) {
  haptic.open()
  router.back()
  if (operations) setSearch(operations)
  router.push(href)
}

/**
 * The one field of Capi (#1570, #1670), the web's own: what is typed finds
 * a page, an account, an operation as it goes; sent, it is a question,
 * answered in bubbles. Opened by the home screen's field and by the
 * magnifier beside the eye on every other page.
 */
export function SearchPanel() {
  const [typed, setTyped] = useState('')
  /** Said aloud: a question, never the name of a page to find. */
  const [spoken, setSpoken] = useState(false)
  const entries = useSearchEntries()
  const groups = useGroups(typed, entries, useOperations(typed))
  const { turns, ask, give, restart, saved, asking } = useConversation()
  const { dictation, leave } = useDictation({
    typed,
    onWords: (words) => {
      setTyped(words)
      setSpoken(true)
      setPicked(null)
      setGiving(false)
    },
  })
  const reading = useReader(turns, dictation?.listens ?? false)
  const keys = useBubbleKeys(entries, { onAsk: send, onSaved: saved })
  const [dock, setDock] = useState(PILL.height + 40)
  const { list, onFrame, onContent, onNewest, forget } = useNewestInSight()
  /** The word being changed: its other values are over the field. */
  const [picked, setPicked] = useState<Changeable | null>(null)
  /** A question Capi missed, on its page in the conversation's place. */
  const [missed, setMissed] = useState<string | null>(null)
  const learning = useLearning(send)
  /** Where a file comes from is over the field. */
  const [giving, setGiving] = useState(false)
  const talking = turns.length > 0
  const finding = !talking && !spoken && typed.trim() !== ''

  function type(value: string) {
    leave()
    setTyped(value)
    setSpoken(false)
    setPicked(null)
    setGiving(false)
  }

  function pick(part: Changeable) {
    type('')
    Keyboard.dismiss()
    if (picked !== part) setPicked(part)
  }

  function send(next: CapiAsking) {
    if (asking) return
    type('')
    // The answer is read whole, not above the keyboard.
    Keyboard.dismiss()
    void ask(next)
  }

  function giveFiles(files: readonly PickedFile[]) {
    // Nothing chosen: the three ways stay there.
    if (files.length === 0) return
    type('')
    Keyboard.dismiss()
    give(files)
  }

  function startOver() {
    haptic.choice()
    type('')
    // The mosaic is seen whole, from its top.
    Keyboard.dismiss()
    forget()
    restart()
  }

  function askTyped() {
    const question = typed.trim()
    if (!question) return
    haptic.choice()
    send({ question })
  }

  if (missed !== null)
    return <WrongAnswerPage missed={missed} onBack={() => setMissed(null)} />
  if (learning.learning)
    return (
      <WordPage
        word={learning.learning.word}
        entries={entries}
        onPick={learning.pick}
        onBack={learning.leave}
      />
    )
  return (
    <>
      <ScrollView
        ref={list}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onLayout={({ nativeEvent }) => onFrame(nativeEvent.layout.height)}
        onContentSizeChange={(_, height) => onContent(height)}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: TOP,
          paddingHorizontal: 16,
        }}
      >
        {talking && (
          <Conversation
            turns={turns}
            keys={keys}
            reading={reading}
            word={{
              picked,
              onPick: pick,
              onLearn: () => learning.start(turns.at(-1)!),
              onUndo: () => learning.undo(turns.at(-1)!),
            }}
            onMissed={(turn) => setMissed(missedQuestion(turns, turn))}
            onNewest={onNewest}
          />
        )}
        {finding && (
          <Results
            groups={groups}
            onOpen={(row) => leaveFor(row.href, row.operations)}
          />
        )}
        {!talking && !finding && (
          <Mosaic onAsk={(question) => send({ question })} />
        )}
        {/* The room of the field and the pills, over the list's end. */}
        <View style={{ height: dock + 8 }} />
      </ScrollView>
      <AskDock onHeight={setDock}>
        {giving ? (
          <GivePills onGive={giveFiles} />
        ) : (
          typed === '' && <Pills turns={turns} picked={picked} onAsk={send} />
        )}
        <AskField
          value={typed}
          onChangeText={type}
          onAsk={askTyped}
          onRestart={talking ? startOver : undefined}
          dictation={dictation}
          spoken={spoken}
          giving={giving}
          onGive={() => {
            leave()
            setGiving(!giving)
          }}
        />
      </AskDock>
    </>
  )
}

/** What to ask in one tap after each answer, or in the place of a word. */
function Pills({
  turns,
  picked,
  onAsk,
}: {
  turns: readonly CapiTurn[]
  picked: Changeable | null
  onAsk: (asking: CapiAsking) => void
}) {
  const theme = useTheme()
  const { instead, next } = pillsAfter(turns)
  const last = turns.at(-1)
  if (last && picked)
    return (
      <PillLine key={picked}>
        {changesOf(last, picked).map(({ name, asking }) => (
          <AskPill key={name} name={name} asking={asking} onAsk={onAsk} />
        ))}
      </PillLine>
    )
  if (next.length + instead.length === 0) return null
  return (
    <PillLine>
      {next.map((asking) => (
        <AskPill key={saidBy(asking)} asking={asking} onAsk={onAsk} />
      ))}
      {instead.length > 0 && (
        <T size={16} color={theme.muted}>
          Plutôt :
        </T>
      )}
      {instead.map((asking) => (
        <AskPill key={saidBy(asking)} asking={asking} onAsk={onAsk} />
      ))}
    </PillLine>
  )
}

/** What a bubble opens, the panel closed first. */
function useBubbleKeys(
  entries: readonly SearchEntry[],
  { onAsk, onSaved }: Pick<BubbleKeys, 'onAsk' | 'onSaved'>,
): BubbleKeys {
  const plain = useTheme()[ANSWER_TONE]
  const things = useMemo(
    () => new Map(entries.map((one) => [`${one.kind}:${one.id}`, one])),
    [entries],
  )
  const entryOf: BubbleKeys['entryOf'] = (thing, color = plain) =>
    thing.kind === 'shop'
      ? shopThing(thing.id, color)
      : (things.get(`${thing.kind}:${thing.id}`) ?? keptThing(thing, color))
  const onOpenLink: BubbleKeys['onOpenLink'] = ({
    page,
    operations,
    period,
  }) => {
    const params = periodSearch(period)
    // The app keeps a few of the web's pages at another address.
    const there = params
      ? { pathname: page, params }
      : (things.get(`page:${page}`)?.href ?? page)
    leaveFor(
      monthPanel(page, period) ?? there,
      operations ? operationsOf(operations) : undefined,
    )
  }
  return {
    onAsk,
    onSaved,
    entryOf,
    onOpenLink,
    onOpenRow: ({ kind, id, name, date }, link) => {
      const entry = entryOf({ kind, id })
      if (kind === 'operation' && date)
        leaveFor('/transactions', { month: monthOf(date), q: name })
      else if (entry?.href) leaveFor(entry.href, entry.operations)
      else if (link) onOpenLink(link)
    },
  }
}

/**
 * Brings the newest question in sight with its answer: at the top when the
 * answer is long, over the field when all fits. Again when the pills under
 * the answer take their room.
 */
function useNewestInSight() {
  const list = useRef<ScrollViewInstance>(null)
  const seen = useRef({ frame: 0, content: 0, newest: -1 })
  function see(change: Partial<typeof seen.current>) {
    Object.assign(seen.current, change)
    const { frame, content, newest } = seen.current
    if (newest < 0) return
    list.current?.scrollTo({
      y: Math.max(0, Math.min(newest, content - frame)),
    })
  }
  return {
    list,
    onFrame: (frame: number) => see({ frame }),
    onContent: (content: number) => see({ content }),
    onNewest: ({ y }: LayoutRectangle) => see({ newest: y }),
    forget: () => {
      seen.current.newest = -1
      list.current?.scrollTo({ y: 0, animated: false })
    },
  }
}
