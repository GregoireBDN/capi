import { currentDay } from '@capi/shared/calendar'
import {
  recurringShareSave,
  savedShareDraft,
  shareDraftReady,
  stoppedShare,
  usualRecurringShare,
} from '@capi/shared/recurring-share'
import type { RecurringShareDraft } from '@capi/shared/recurring-share'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { contactsQuery } from '#/add/queries'
import type { RecurringItemDto } from '#/api/types.gen'
import { useModules } from '#/lib/queries'
import { useCategoryShares } from '#/owed/category-shares'
import { saveShare } from '../queries'

const NOBODY: never[] = []

/** The « Partager » page of an item (#359, #1879): its draft, its saves. */
export function useItemShare(item: RecurringItemDto) {
  const today = currentDay()
  const on = useModules()('shared-expenses')
  const contacts = useQuery({ ...contactsQuery, enabled: on }).data ?? NOBODY
  const usual = usualRecurringShare(item, useCategoryShares(), today)
  const [draft, setDraft] = useState(() => savedShareDraft(item))
  const byCategory = usual !== null
  const send = async (next: RecurringShareDraft) => {
    const save = recurringShareSave(item, next, { byCategory, today })
    await saveShare(item.id, save)
    return { text: save.done }
  }
  return {
    draft,
    /** What its category makes of a charge; null when it is not shared. */
    usual,
    contacts,
    ready: shareDraftReady(item, draft, byCategory),
    onChange: setDraft,
    /** Left without saving: what is stored again. */
    reset: () => setDraft(savedShareDraft(item)),
    save: () => send(draft),
    /** « Ne plus partager »; undefined when it has no share of its own. */
    stop: item.share ? () => send(stoppedShare(draft, byCategory)) : undefined,
  }
}

export type ItemShare = ReturnType<typeof useItemShare>
