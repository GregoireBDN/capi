import { readableBanks } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import {
  afterSteps,
  banksDue,
  isWallet,
  readToday,
  syncFace,
  syncWords,
  waitingReads,
} from '@capi/shared/sync-all'
import type { SyncFace } from '@capi/shared/sync-all'
import { cn } from '@capi/ui/lib/utils'
import { Spinner } from '@capi/ui'
import { focusManager, useMutation, useQuery } from '@tanstack/react-query'
import { CheckIcon, ChevronRightIcon, RotateCwIcon } from 'lucide-react'
import { useEffect, useEffectEvent } from 'react'
import {
  bankConnectionsQuery,
  bankErrorMessage,
} from '#/components/bank-connections'
import {
  importsQuery,
  useOpenSync,
  useReadStatements,
} from '#/components/import'
import { lookingAtExample } from '#/lib/example'
import { useModuleOn } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { toast } from '#/lib/toast'
import { useDayRead } from './sync-all'

/**
 * What the banks brought, on the dashboard (#1831, the owner's « La touche
 * bleue », 2026-12-31; it was « Importer », #1478). The first opening of
 * the day reads every bank and wallet by itself; the key keeps its place
 * meanwhile, pale, then says it: blue with the number of new operations, or
 * « À jour ». A press opens the steps: each statement to confirm on its
 * page, the accounts with nothing new, how the placements moved. Nothing
 * enters an account before it is confirmed there.
 */
export function SyncCard() {
  const { day, state } = useDayRead()
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const imports = useQuery(importsQuery)
  const cryptoOn = useModuleOn('crypto')
  const openSync = useOpenSync()
  const readStatements = useReadStatements()

  const today = currentDay()
  const connections = banks.data?.connections ?? []
  const known = banks.data && accounts.data && imports.data
  const sources = {
    banks: readableBanks(connections, today).length > 0,
    wallets: cryptoOn && (accounts.data ?? []).some(isWallet),
  }
  const open = useEffectEvent(() => {
    if (known && !lookingAtExample()) void day.open(sources)
  })
  const ready = Boolean(known)
  useEffect(() => {
    if (ready) open()
    // Back in front, perhaps on another day.
    return focusManager.subscribe((focused) => focused && open())
  }, [ready])

  const again = useMutation({
    mutationFn: () => day.again(sources),
    onSuccess: (problem) => problem && toast.error(problem),
    onError: (error) => toast.error(bankErrorMessage(error)),
  })
  const waiting = waitingReads(imports.data ?? [])
  const confirm = useMutation({
    mutationFn: () => readStatements(waiting.map(({ id }) => id)),
    onSuccess: (reads) => {
      const after = day.takeAfter()
      if (reads.length + afterSteps(after).length > 0) openSync(reads, after)
    },
    onError: (error) => toast.error(bankErrorMessage(error)),
  })

  const face = syncFace({
    reading: state.reading,
    waiting,
    due:
      readToday(state.at, today) &&
      banksDue(connections, imports.data ?? [], today).length > 0,
    justRead: state.justRead,
  })
  if (!face) return null
  const steps = afterSteps(state.after).length > 0
  return (
    <SyncKey
      face={face}
      opens={face.kind === 'news' || (face.kind === 'upToDate' && steps)}
      busy={confirm.isPending}
      filled={state.total > 0 ? state.done / state.total : 0}
      onPress={() =>
        face.kind === 'again' ? again.mutate() : confirm.mutate()
      }
    />
  )
}

const ICONS = {
  reading: <Spinner />,
  news: null,
  again: <RotateCwIcon aria-hidden />,
  upToDate: <CheckIcon aria-hidden />,
}

/** The key itself: one height in every state, so nothing moves under it. */
function SyncKey({
  face,
  opens,
  busy,
  filled,
  onPress,
}: {
  face: NonNullable<SyncFace>
  /** Whether a press opens the steps. */
  opens: boolean
  busy: boolean
  /** From 0 to 1, while it reads. */
  filled: number
  onPress: () => void
}) {
  const news = face.kind === 'news'
  const count = news ? face.operations : 0
  const words = syncWords(face)
  const pressed = opens || face.kind === 'again'
  return (
    <button
      type="button"
      disabled={!pressed}
      aria-label={count > 0 ? `${count} ${words.toLowerCase()}` : words}
      aria-busy={face.kind === 'reading' || busy}
      onClick={() => !busy && onPress()}
      className={cn(
        'focus-visible:ring-ring/50 relative flex min-h-[56px] w-full items-center gap-[12px] overflow-hidden rounded-full px-[20px] text-left text-[18px] font-semibold max-[360px]:gap-[8px] max-[360px]:px-[16px] max-[360px]:text-[16px] outline-none focus-visible:ring-[3px]',
        news ? 'key-primary key-shadow' : 'bg-month-band',
      )}
    >
      {/* Fills as the accounts come, one after the other. */}
      {face.kind === 'reading' && (
        <span
          aria-hidden
          className="bg-primary/10 absolute inset-y-0 left-0 transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${filled * 100}%` }}
        />
      )}
      {count > 0 ? (
        <span className="bg-primary-foreground text-primary relative grid h-[32px] min-w-[32px] shrink-0 place-items-center rounded-full px-[8px] tabular-nums">
          <span className="cap-trim">{count}</span>
        </span>
      ) : (
        ICONS[face.kind] && (
          <span className="text-primary relative grid size-[22px] shrink-0 place-items-center [&_svg]:size-[22px]">
            {ICONS[face.kind]}
          </span>
        )
      )}
      <span role="status" className="relative min-w-0 flex-1 truncate">
        {words}
      </span>
      {opens && (
        <span className="relative grid size-[22px] shrink-0 place-items-center [&_svg]:size-[22px]">
          {busy ? <Spinner /> : <ChevronRightIcon aria-hidden />}
        </span>
      )}
    </button>
  )
}
