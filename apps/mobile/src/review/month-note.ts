import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { cleanNote, NOTE_SAVE_DELAY_MS } from '@capi/shared/month-review'
import type { MonthCloseDto } from '#/api/types.gen'
import { storeMonth, updateMonthClose } from './queries'

/**
 * The notes as typed, by month, until they are saved: kept while the app
 * runs (never on the phone), so another month or page and back finds the
 * text again, and a close freezes what was typed last.
 */
const typed = new Map<string, string>()

/** The note a close freezes: the one typed, else the saved one. */
export function noteToClose(review: { month: string; notes: string | null }) {
  const draft = typed.get(review.month)
  return draft === undefined ? review.notes : cleanNote(draft)
}

/** Frozen by the close: nothing typed is left to save. */
export const dropNote = (month: string) => typed.delete(month)

/** A month's note and its close are sent one after the other. */
export const monthWrites = (month: string) => ({
  scope: { id: `month-close-${month}` },
})

export type NoteStatus = 'idle' | 'saving' | 'saved' | 'failed'

/**
 * The month's note typed on the page, saved by itself (#1283): a second
 * after the last letter, when the field is left and when the page goes.
 */
export function useMonthNote(review: MonthCloseDto) {
  const { month, notes } = review
  const [text, setText] = useState(() => typed.get(month) ?? notes ?? '')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const save = useMutation({
    ...monthWrites(month),
    mutationFn: (note: string | null) =>
      updateMonthClose(month, { notes: note }),
    onSuccess: (saved) => {
      storeMonth(saved)
      // More was typed meanwhile: its own save follows.
      const draft = typed.get(month)
      if (draft === undefined || cleanNote(draft) === saved.notes)
        typed.delete(month)
    },
  })
  const { mutate } = save
  const saved = useRef(notes)
  saved.current = save.data?.notes ?? notes
  const saveNow = useRef(() => {})
  saveNow.current = () => {
    clearTimeout(timer.current)
    const draft = typed.get(month)
    if (draft === undefined) return
    const note = cleanNote(draft)
    if (note === saved.current && !save.isError) typed.delete(month)
    else mutate(note)
  }
  // Leaving the page saves what waits.
  useEffect(() => () => saveNow.current(), [])
  // A text found again after its save failed on another visit.
  const leftOver = save.isIdle && typed.has(month) && cleanNote(text) !== notes
  let status: NoteStatus = 'idle'
  if (save.isPending) status = 'saving'
  else if (save.isError || leftOver) status = 'failed'
  else if (save.isSuccess) status = 'saved'
  return {
    text,
    status,
    type: (value: string) => {
      setText(value)
      typed.set(month, value)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => saveNow.current(), NOTE_SAVE_DELAY_MS)
    },
    leave: () => saveNow.current(),
    retry: () => saveNow.current(),
  }
}
