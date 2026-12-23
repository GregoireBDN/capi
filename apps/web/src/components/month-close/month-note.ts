import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { MonthCloseDto } from '#/api/types.gen'
import { DRAFTS_KEY } from '#/lib/drafts'
import {
  monthCloseErrorMessage,
  monthCloseKeys,
  updateMonthClose,
} from './queries'

/** Typing stops this long before the note is saved. */
const SAVE_DELAY_MS = 1_000

/** One toast, however many saves fail in a row. */
const ERROR_TOAST = 'month-note'

/** What the note holds: nothing typed (or only spaces) is no note. */
const cleanNote = (note: string) => (note.trim() === '' ? null : note.trim())

const draftKey = (month: string) => [DRAFTS_KEY, 'month-note', month] as const

/**
 * The note as typed, even when its save failed: undefined once saved. Kept in
 * the page's memory only (never on the device), so another month or page and
 * back finds the text again.
 */
const readDraft = (queryClient: QueryClient, month: string) =>
  queryClient.getQueryData<string>(draftKey(month))

/** Forgets the draft: saved, or frozen by the close. */
export function dropDraft(queryClient: QueryClient, month: string) {
  queryClient.removeQueries({ queryKey: draftKey(month) })
  toast.dismiss(ERROR_TOAST)
}

/**
 * The note a close freezes: the one typed, else the saved one. Read when the
 * close is sent, after the note's own save.
 */
export function noteToClose(queryClient: QueryClient, month: string) {
  const draft = readDraft(queryClient, month)
  if (draft !== undefined) return cleanNote(draft)
  return (
    queryClient.getQueryData<MonthCloseDto>(monthCloseKeys.month(month))
      ?.notes ?? null
  )
}

/**
 * Saves of one month's note and its close run one after the other: « Clôturer »
 * tapped from the field first saves it, and a closed month refuses notes.
 */
export const monthWrites = (month: string) => ({
  scope: { id: `month-close-${month}` },
  // Offline, a save fails at once and says so instead of waiting silently.
  networkMode: 'always' as const,
})

/** Runs `save` once typing stops, and when the field goes away. */
function useDelayedSave(save: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  })
  useEffect(
    () => () => {
      if (timer.current !== undefined) latest.current()
    },
    [],
  )
  return {
    start: () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => latest.current(), SAVE_DELAY_MS)
    },
    cancel: () => clearTimeout(timer.current),
    /** Something was typed since the field is on screen. */
    used: () => timer.current !== undefined,
  }
}

/** The month's note typed on the page, saved by itself (#1283). */
export function useMonthNote(
  review: MonthCloseDto,
  onSaved: (review: MonthCloseDto) => void,
) {
  const queryClient = useQueryClient()
  const { month, notes } = review
  // What is typed while the field is in use, else the saved note.
  const [draft, setDraft] = useState(() => readDraft(queryClient, month))
  const typing = useRef(false)

  const save = useMutation({
    ...monthWrites(month),
    mutationFn: (note: string | null) =>
      updateMonthClose(month, { notes: note }),
    onSuccess: (saved) => {
      onSaved(saved)
      const typed = readDraft(queryClient, month)
      // More was typed meanwhile: its own save follows.
      if (typed !== undefined && cleanNote(typed) !== saved.notes) return
      dropDraft(queryClient, month)
      if (!typing.current) setDraft(undefined)
    },
    // Said wherever the owner is by then: the save may outlive the page.
    onError: (error) =>
      toast.error('Note du mois pas enregistrée', {
        id: ERROR_TOAST,
        description: monthCloseErrorMessage(error),
      }),
  })

  const saveNow = () => {
    delayed.cancel()
    const typed = readDraft(queryClient, month)
    if (typed === undefined) {
      if (!typing.current) setDraft(undefined)
      return
    }
    const note = cleanNote(typed)
    if (save.isPending && save.variables === note) return
    if (!save.isPending && note === notes) {
      save.reset()
      dropDraft(queryClient, month)
      if (!typing.current) setDraft(undefined)
      return
    }
    save.mutate(note)
  }
  const delayed = useDelayedSave(saveNow)

  // A text found again after its save failed on another visit.
  const leftOver =
    save.isIdle &&
    !delayed.used() &&
    draft !== undefined &&
    cleanNote(draft) !== notes

  return {
    text: draft ?? notes ?? '',
    status: noteStatus(save.status, leftOver),
    type: (value: string) => {
      typing.current = true
      setDraft(value)
      queryClient.setQueryData(draftKey(month), value)
      delayed.start()
    },
    leave: () => {
      typing.current = false
      saveNow()
    },
    retry: saveNow,
  }
}

export type NoteStatus = 'idle' | 'saving' | 'saved' | 'failed'

function noteStatus(
  save: 'idle' | 'pending' | 'success' | 'error',
  leftOver: boolean,
): NoteStatus {
  if (save === 'pending') return 'saving'
  if (save === 'error' || leftOver) return 'failed'
  return save === 'success' ? 'saved' : 'idle'
}
