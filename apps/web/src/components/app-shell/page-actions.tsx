import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import type { ReactNode } from 'react'

/**
 * A rare action of a page (`PageHeader`'s `actions`): a wide key at the
 * page's very end, on every width (`PageEndActions`, #1541).
 */
export interface PageAction {
  label: string
  /** A lucide icon element. */
  icon: ReactNode
  onSelect: () => void
  loading?: boolean
  disabled?: boolean
}

type Slot = HTMLElement | null

/**
 * An action a section of the page put at the page's end
 * (`useRegisterPageAction`): its latest icon and handler are read when
 * they are shown.
 */
interface RegisteredAction {
  id: string
  label: string
  disabled?: boolean
  loading?: boolean
  icon: () => ReactNode
  onSelect: () => void
}

const PageActionsSlotContext = createContext<{
  slot: Slot
  setSlot: (slot: Slot) => void
  endSlot: Slot
  setEndSlot: (slot: Slot) => void
  monthSlot: Slot
  setMonthSlot: (slot: Slot) => void
  titleEndSlot: Slot
  setTitleEndSlot: (slot: Slot) => void
  registered: readonly RegisteredAction[]
  register: (action: RegisteredAction) => void
  unregister: (id: string) => void
} | null>(null)

/**
 * Lets `AppHeader` host a key of the page shown (the vault's time),
 * `PageEndSlot` its rare actions, `MonthBarSlot` its month (`MonthNavigator`, #401) and `PageHeader` the
 * end of the title's row: they register their slot elements, the page's
 * pieces render into them through portals.
 */
export function PageActionsSlotProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<Slot>(null)
  const [endSlot, setEndSlot] = useState<Slot>(null)
  const [monthSlot, setMonthSlot] = useState<Slot>(null)
  const [titleEndSlot, setTitleEndSlot] = useState<Slot>(null)
  const [registered, setRegistered] = useState<readonly RegisteredAction[]>([])
  // In place when it is already there, so they keep their order.
  const register = useCallback((action: RegisteredAction) => {
    setRegistered((list) =>
      list.some((item) => item.id === action.id)
        ? list.map((item) => (item.id === action.id ? action : item))
        : [...list, action],
    )
  }, [])
  const unregister = useCallback((id: string) => {
    setRegistered((list) => list.filter((item) => item.id !== id))
  }, [])
  return (
    <PageActionsSlotContext.Provider
      value={{
        slot,
        setSlot,
        endSlot,
        setEndSlot,
        monthSlot,
        setMonthSlot,
        titleEndSlot,
        setTitleEndSlot,
        registered,
        register,
        unregister,
      }}
    >
      {children}
    </PageActionsSlotContext.Provider>
  )
}

/** The page's end, null outside the shell or before it mounts. */
export function usePageEndSlot(): Slot {
  return useContext(PageActionsSlotContext)?.endSlot ?? null
}

/** Ref callback for the page's end (`PageEndSlot`). */
export function useSetPageEndSlot(): ((slot: Slot) => void) | undefined {
  return useContext(PageActionsSlotContext)?.setEndSlot
}

/** The header's slot, null outside the shell or before it mounts. */
export function usePageKeySlot(): Slot {
  return useContext(PageActionsSlotContext)?.slot ?? null
}

/** Whether the page is shown inside the authenticated shell (its header). */
export function useInShell(): boolean {
  return useContext(PageActionsSlotContext) !== null
}

/** Ref callback for the header's slot for a key of the page. */
export function useSetPageKeySlot(): ((slot: Slot) => void) | undefined {
  return useContext(PageActionsSlotContext)?.setSlot
}

/**
 * The month bar's slot (#401, `MonthBarSlot`): the top of the page's
 * column, above its title (#505). Null outside the shell or before it
 * mounts.
 */
export function usePageMonthSlot(): Slot {
  return useContext(PageActionsSlotContext)?.monthSlot ?? null
}

/** Ref callback for the element that hosts the page's month (`MonthBarSlot`). */
export function useSetPageMonthSlot(): ((slot: Slot) => void) | undefined {
  return useContext(PageActionsSlotContext)?.setMonthSlot
}

/**
 * The end of the page title's row (`PageHeader`): the month's status on the
 * dashboard, « Filtres » on phones (#401). Null outside the shell.
 */
export function usePageTitleEndSlot(): Slot {
  return useContext(PageActionsSlotContext)?.titleEndSlot ?? null
}

/** Ref callback for the end of the page title's row (`PageHeader`). */
export function useSetPageTitleEndSlot(): ((slot: Slot) => void) | undefined {
  return useContext(PageActionsSlotContext)?.setTitleEndSlot
}

/** What the page's sections put at its end, after `PageHeader`'s own. */
export function useRegisteredPageActions(): PageAction[] {
  const registered = useContext(PageActionsSlotContext)?.registered ?? []
  return registered.map(({ id: _id, icon, ...action }) => ({
    ...action,
    icon: icon(),
  }))
}

/**
 * Puts a section's rare action at the page's end (`PageEndActions`, #1541);
 * `null` takes it out (e.g. when the section is hidden).
 */
export function useRegisterPageAction(action: PageAction | null): void {
  const context = useContext(PageActionsSlotContext)
  const register = context?.register
  const unregister = context?.unregister
  const id = useId()
  const latest = useRef(action)
  useEffect(() => {
    latest.current = action
  })
  const present = action !== null
  const label = action?.label ?? ''
  const disabled = action?.disabled
  const loading = action?.loading
  useEffect(() => {
    if (!register || !unregister || !present) return
    register({
      id,
      label,
      disabled,
      loading,
      icon: () => latest.current?.icon,
      onSelect: () => latest.current?.onSelect(),
    })
    return () => unregister(id)
  }, [register, unregister, id, present, label, disabled, loading])
}
