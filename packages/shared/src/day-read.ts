/**
 * The read of everything connected at the first opening of the day (#1831),
 * for the web and the phone: what is under way and how it ended, kept
 * outside the pages, so leaving the dashboard while it reads loses nothing.
 */

import { feedsOf } from './bank-connection'
import type { BankConnection, BankReads } from './bank-connection'
import { currentDay } from './calendar'
import { banksDue, readToday, walletsDue } from './sync-all'
import type {
  PlacementChange,
  SyncAfter,
  SyncedAccount,
  SyncedImport,
} from './sync-all'

/** What is connected, as the API says it now. */
export interface Connected<TBank extends BankConnection> {
  banks: readonly TBank[]
  imports: readonly SyncedImport[]
  accounts: readonly (SyncedAccount & { id: string; name: string })[]
}

/** What the dashboard sees connected. */
export interface Sources {
  banks: boolean
  /** Wallets, while Crypto is switched on. */
  wallets: boolean
}

/** What each app gives from its own client and its own device. */
export interface DayReadApi<TBank extends BankConnection> {
  /** Asked again, never from what the page already holds. */
  connected: () => Promise<Connected<TBank>>
  readBanks: (
    banks: readonly TBank[],
    onRead: () => void,
  ) => Promise<BankReads<unknown>>
  readWallets: () => Promise<PlacementChange[]>
  /** When this device last read by itself, 0 when never. */
  lastAt: () => number
  keepAt: (at: number) => void
  /** Banks were read: whatever shows them is read again. */
  changed: () => Promise<unknown>
}

export interface DayRead {
  reading: boolean
  /** Accounts read so far, of `total`; the wallets count for one. */
  done: number
  total: number
  /** A read just ended: the key says so until the page is left. */
  justRead: boolean
  /** When this device last read by itself, 0 when never. */
  at: number
  /** What had nothing to confirm, for the summary's steps. */
  after: SyncAfter
}

const NOTHING: SyncAfter = { unchanged: [], placements: [] }
/** Before anything is known, and what the server draws. */
export const NO_READ: DayRead = {
  reading: false,
  done: 0,
  total: 0,
  justRead: false,
  at: 0,
  after: NOTHING,
}

/** Reads what is due, told as it goes. */
async function readDue<TBank extends BankConnection>(
  api: DayReadApi<TBank>,
  sources: Sources,
  told: {
    today: string
    total: (accounts: number) => void
    one: () => void
  },
) {
  const { banks, imports, accounts } = await api.connected()
  const due = banksDue(banks, imports, told.today)
  const wallets = sources.wallets && walletsDue(accounts, told.today)
  const fed = due.reduce((count, bank) => count + feedsOf(bank).length, 0)
  told.total(fed + Number(wallets))
  // A chain that fails never fails this: the Crypto page tells it.
  const [{ upToDate, problem }, placements] = await Promise.all([
    api.readBanks(due, told.one),
    wallets
      ? api
          .readWallets()
          .catch(() => [])
          .finally(told.one)
      : [],
  ])
  const unchanged = upToDate.flatMap((id) => {
    const account = accounts.find((held) => held.id === id)
    return account ? [account.name] : []
  })
  return { problem, after: { unchanged, placements } }
}

export function createDayRead<TBank extends BankConnection>(
  api: DayReadApi<TBank>,
) {
  let state: DayRead | null = null
  const listeners = new Set<() => void>()
  const get = () => (state ??= { ...NO_READ, at: api.lastAt() })
  const set = (change: Partial<DayRead>) => {
    state = { ...get(), ...change }
    listeners.forEach((listener) => listener())
  }

  /** Reads what is due; answers what stopped it, in the user's words. */
  async function read(sources: Sources, now: number): Promise<string | null> {
    if (get().reading) return null
    // Told before it starts: a read cut short is not begun again today.
    api.keepAt(now)
    set({ reading: true, done: 0, total: 0, justRead: false, at: now })
    let justRead = false
    try {
      const { problem, after } = await readDue(api, sources, {
        today: currentDay(new Date(now)),
        total: (total) => set({ total }),
        one: () => set({ done: get().done + 1 }),
      })
      justRead = problem === null
      set({ after })
      return problem
    } finally {
      // Before the key speaks: it says what the page then holds.
      await api.changed().catch(() => undefined)
      set({ reading: false, justRead })
    }
  }

  return {
    get,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /**
     * The dashboard is looked at: reads once a day by itself, while
     * something is connected. Silent when it fails: nobody asked.
     */
    open: async (sources: Sources, now = Date.now()): Promise<void> => {
      if (get().reading) return
      const today = currentDay(new Date(now))
      const connected = sources.banks || sources.wallets
      if (connected && !readToday(api.lastAt(), today)) {
        await read(sources, now).catch(() => undefined)
      } else if (get().justRead) set({ justRead: false })
    },
    /** « Relire la banque »: asked for, so what stops it is told. */
    again: (sources: Sources, now = Date.now()) => read(sources, now),
    /** The steps after the statements, shown once. */
    takeAfter: (): SyncAfter => {
      const { after } = get()
      set({ after: NOTHING })
      return after
    },
  }
}
