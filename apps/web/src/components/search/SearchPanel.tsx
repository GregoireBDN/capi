import { useNavigate } from '@tanstack/react-router'
import type { NavigateOptions } from '@tanstack/react-router'
import {
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ComponentProps, RefObject } from 'react'
import {
  Kbd,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  cn,
  useIsMobile,
} from '@capi/ui'
import {
  NEW_CONVERSATION,
  operationsOf,
  periodSearch,
  pillsAfter,
} from '@capi/shared/conversation'
import type { Changeable } from '@capi/shared/conversation'
import { changesOf } from '@capi/shared/conversation-words'
import { missedQuestion } from '@capi/shared/wrong-answer'
import { WrongAnswerPage } from '#/components/feedback'
import { SheetScroll } from '#/components/sheets'
import {
  setSearchOpen,
  toggleSearch,
  useSearchOpen,
  useSearchShortcut,
} from '#/lib/search-open'
import type { BubbleKeys } from './AnswerBubble'
import { AskField } from './AskField'
import { AskPills } from './AskPills'
import { Conversation } from './Conversation'
import { DropVeil } from './DropVeil'
import { operationTarget, PLAIN, shopThing, useSearchEntries } from './entries'
import type { SearchEntry } from './entries'
import { keptThing } from './kept-things'
import { Mosaic } from './mosaic'
import { SearchResults, useGroups } from './SearchResults'
import type { Row } from './SearchResults'
import { useConversation } from './use-conversation'
import type { CapiAsking, CapiTurn } from './use-conversation'
import { useDictation } from './use-dictation'
import { useLearning } from './use-learning'
import { useOperations } from './use-operations'
import { useReader } from './use-reader'
import { useRowKeys } from './use-row-keys'
import { WordPage } from './WordPage'

/** One height whatever is found: only the list moves (the owner, #1279). */
const STEADY = cn(
  'data-[side=bottom]:h-[min(88dvh,calc(100dvh-var(--keyboard-inset,0px)-2rem))]',
  'data-[side=center]:h-[min(40rem,calc(100svh-2rem))] data-[side=center]:sm:max-w-xl',
)

/**
 * The one field of Capi (#1570, #1670): what is typed finds a page, an
 * account, an operation as it goes (« Liste par groupes », 2026-12-27);
 * sent, it is a question, answered in bubbles (« En bulles », 2026-12-29).
 * A half panel on a phone, opened by the dashboard's field or the header's
 * magnifier; a centred window on a computer, also opened by the sidebar's
 * row or ⌘K / Ctrl K, driven by the keyboard alone (↑ ↓, Entrée, Échap;
 * ⌘K again starts a new conversation).
 * Mounted once by the authenticated layout.
 */
export function SearchPanel() {
  const open = useSearchOpen()
  const isMobile = useIsMobile()
  /** Starts over; false when there is no conversation to leave. */
  const restart = useRef<() => boolean>(null)

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k') return
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      event.preventDefault()
      if (!restart.current?.()) toggleSearch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // A page left with the panel open (sign-out) does not find it open again.
  useEffect(() => () => setSearchOpen(false), [])

  return (
    <Sheet open={open} onOpenChange={setSearchOpen}>
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        showCloseButton={isMobile}
        // On a computer the field takes the focus at once. On a phone its
        // keyboard waits for a tap: the mosaic is seen whole.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          const panel = event.currentTarget as HTMLElement | null
          const field =
            panel?.querySelector<HTMLInputElement>('input[type=text]')
          ;(isMobile ? panel : field)?.focus()
        }}
        className={cn(
          'flex flex-col gap-0 overflow-hidden outline-none data-[side=bottom]:pb-0 data-[side=center]:overflow-hidden data-[side=center]:p-0',
          STEADY,
        )}
      >
        <SheetTitle className="sr-only">Demander à Capi</SheetTitle>
        <SheetDescription className="sr-only">
          Une question sur votre argent, ou un mot pour trouver une page, un
          compte, une opération
        </SheetDescription>
        <SearchBody onPhone={isMobile} restartRef={restart} />
      </SheetContent>
    </Sheet>
  )
}

function SearchBody({
  onPhone,
  restartRef,
}: {
  onPhone: boolean
  restartRef: RefObject<(() => boolean) | null>
}) {
  const [typed, setTyped] = useState('')
  /** Said aloud: a question, never the name of a page to find. */
  const [spoken, setSpoken] = useState(false)
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const entries = useSearchEntries()
  const operations = useOperations(typed)
  const groups = useGroups(typed, entries, operations.rows)
  const { turns, ask, give, restart, saved, asking } = useConversation()
  const { openRow, keys } = usePanelKeys(entries, {
    onAsk: send,
    onSaved: saved,
  })
  const { dictation, leave } = useDictation({
    typed: () => field.current?.value ?? '',
    onWords: (words) => {
      setTyped(words)
      setSpoken(true)
    },
    onEnd: () => field.current?.focus(),
  })
  const { reading, wake } = useReader(turns, dictation?.state === 'listening')

  /** The word being changed: its other values are over the field. */
  const [picked, setPicked] = useState<Changeable | null>(null)
  /** A question Capi missed, on its page in the conversation's place. */
  const [missed, setMissed] = useState<string | null>(null)
  const learning = useLearning(send)
  const page = pageOver({ missed, comeBack, learning, entries, onPhone })

  const talking = turns.length > 0
  const finding = !talking && !spoken && typed.trim() !== ''
  const rows = finding ? groups.flatMap((group) => group.rows) : []
  const { current, setActive, onKeyDown } = useRowKeys(list, rows, enter)

  function change(value: string) {
    leave()
    setTyped(value)
    setSpoken(false)
    setActive(0)
    setPicked(null)
  }

  function pick(part: Changeable) {
    change('')
    if (picked !== part) setPicked(part)
  }

  function send(next: CapiAsking) {
    if (asking) return
    change('')
    wake()
    // The answer is read whole, not above the keyboard.
    if (onPhone) (document.activeElement as HTMLElement | null)?.blur()
    else field.current?.focus()
    void ask(next)
  }

  /** Files chosen or dropped (#1676): looked at as soon as they come. */
  function giveFiles(files: File[]) {
    if (files.length === 0) return
    change('')
    give(files)
    if (!onPhone) field.current?.focus()
  }

  function startOver() {
    if (!talking) return false
    change('')
    setMissed(null)
    restart()
    if (list.current) list.current.scrollTop = 0
    if (!onPhone) field.current?.focus()
    return true
  }
  useImperativeHandle(restartRef, () => startOver)

  function comeBack() {
    setMissed(null)
    // The field is there again in the next frame.
    if (!onPhone) requestAnimationFrame(() => field.current?.focus())
  }

  function askTyped() {
    const question = typed.trim()
    if (question) send({ question })
    else field.current?.focus()
  }

  /** On a computer the tinted row opens; a phone has none, its key asks. */
  function enter(row: Row | undefined) {
    const old = operations.old && operations.rows.some((one) => one === row)
    if (row && !onPhone && !old) openRow(row)
    else askTyped()
  }

  // Not while something is being said on a page in the conversation's place.
  const drop = <DropVeil off={page !== null} onFiles={giveFiles} />
  if (page)
    return (
      <>
        {page}
        {drop}
      </>
    )
  return (
    <>
      <SheetScroll
        ref={list}
        className={cn(
          'relative px-[16px] pt-[24px] pb-[12px]',
          // The bubbles fade under the grabber.
          talking &&
            '[mask-image:linear-gradient(to_bottom,transparent_4px,black_28px)]',
        )}
        {...(finding && {
          id: listId,
          role: 'listbox',
          'aria-label': 'Résultats',
        })}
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
          />
        )}
        {finding && (
          <SearchResults
            listId={listId}
            groups={groups}
            current={current}
            onPoint={setActive}
            onOpen={openRow}
          />
        )}
        {!talking && !finding && (
          <Mosaic onAsk={(question) => send({ question })} />
        )}
      </SheetScroll>
      <div className="shrink-0 space-y-[12px] px-[16px] pt-[4px] pb-[max(16px,env(safe-area-inset-bottom))]">
        {typed === '' && <Pills turns={turns} picked={picked} onAsk={send} />}
        <AskField
          ref={field}
          onAsk={askTyped}
          onRestart={talking ? startOver : undefined}
          onGive={giveFiles}
          dictation={dictation}
          value={typed}
          onChange={(event) => change(event.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Demander à Capi ou rechercher"
          {...(!talking && listProps(listId, finding, current))}
        />
        {!onPhone && <KeyHints rows={rows.length > 0} talking={talking} />}
      </div>
      {drop}
    </>
  )
}

/** What stands in the conversation's place: one page at a time. */
function pageOver({
  missed,
  comeBack,
  learning: { learning, pick, leave },
  ...shown
}: {
  missed: string | null
  comeBack: () => void
  learning: ReturnType<typeof useLearning>
} & Pick<ComponentProps<typeof WordPage>, 'entries' | 'onPhone'>) {
  if (missed !== null)
    return <WrongAnswerPage missed={missed} onBack={comeBack} />
  if (!learning) return null
  return (
    <WordPage word={learning.word} onPick={pick} onBack={leave} {...shown} />
  )
}

/** The field over its list; `current` is -1 when nothing is found. */
const listProps = (listId: string, finding: boolean, current: number) =>
  ({
    role: 'combobox',
    'aria-expanded': finding,
    'aria-controls': finding ? listId : undefined,
    'aria-autocomplete': 'list',
    'aria-activedescendant': current < 0 ? undefined : `${listId}-${current}`,
  }) as const

/** What to ask in one tap after an answer, or in the place of a word. */
function Pills({
  turns,
  picked,
  onAsk,
}: {
  turns: readonly CapiTurn[]
  picked: Changeable | null
  onAsk: (asking: CapiAsking) => void
}) {
  const { next, instead } = pillsAfter(turns)
  const last = turns.at(-1)
  const changes = last && picked ? changesOf(last, picked) : null
  const asked = (asking: CapiAsking) => ({ asking })
  return (
    <div
      // Another line of keys starts from its own first one.
      key={picked}
      className="-mx-[16px] flex gap-[12px] overflow-x-auto px-[16px] [scrollbar-width:none] empty:hidden [&::-webkit-scrollbar]:hidden"
    >
      <AskPills
        pills={changes ?? next.map(asked)}
        onAsk={onAsk}
        // All in sight on a computer, where nothing says it slides.
        className="md:flex-wrap"
      />
      {!changes && (
        <AskPills title="Plutôt :" pills={instead.map(asked)} onAsk={onAsk} />
      )}
    </div>
  )
}

/** What a tap opens, the panel closed first. */
function usePanelKeys(
  entries: readonly SearchEntry[],
  { onAsk, onSaved }: Pick<BubbleKeys, 'onAsk' | 'onSaved'>,
): { openRow: (row: Row) => void; keys: BubbleKeys } {
  const navigate = useNavigate()
  const things = useMemo(
    () => new Map(entries.map((one) => [`${one.kind}:${one.id}`, one])),
    [entries],
  )
  function go(target: NavigateOptions) {
    setSearchOpen(false)
    void navigate(target)
  }
  const entryOf: BubbleKeys['entryOf'] = (thing, color = PLAIN) =>
    thing.kind === 'shop'
      ? shopThing(thing.id, color)
      : (things.get(`${thing.kind}:${thing.id}`) ?? keptThing(thing, color))
  const onOpenLink: BubbleKeys['onOpenLink'] = ({ page, operations, period }) =>
    go({
      // An address of the web, from `SEARCH_PAGES` or a thing's own.
      to: page,
      search: operations ? operationsOf(operations) : periodSearch(period),
    } as NavigateOptions)
  return {
    openRow: (row) => go(row.target),
    keys: {
      onAsk,
      onSaved,
      entryOf,
      onOpenLink,
      onOpenRow: (row, link) => {
        const target =
          row.kind === 'operation' && row.date
            ? operationTarget(row.date, row.name)
            : entryOf(row)?.target
        if (target) go(target)
        else if (link) onOpenLink(link)
      },
    },
  }
}

function KeyHints({ rows, talking }: { rows: boolean; talking: boolean }) {
  const shortcut = useSearchShortcut()
  return (
    <div
      aria-hidden
      className="text-muted-foreground flex items-center gap-4 px-3 text-xs"
    >
      {rows && <KeyHint keys="↑↓" does="choisir" />}
      <KeyHint keys="↵" does={rows ? 'ouvrir' : 'demander'} />
      {talking && (
        <KeyHint keys={shortcut} does={NEW_CONVERSATION.toLowerCase()} />
      )}
      <KeyHint keys="esc" does="fermer" />
    </div>
  )
}

function KeyHint({ keys, does }: { keys: string; does: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <Kbd>{keys}</Kbd>
      {does}
    </span>
  )
}
