import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { parseEurosToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import {
  dueDateOf,
  monthlyNeed,
  stepErrors,
  stepsOf,
} from '@capi/shared/envelope-steps'
import type { When } from '@capi/shared/envelope-steps'
import { likelySource } from '@capi/shared/envelopes'
import type { EnvelopeTemplate } from '@capi/shared/envelopes'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import type { CreateEnvelopeDto } from '#/api/types.gen'
import { categoriesQuery } from '#/lib/queries'
import { useFree } from '../sources'

/** « Nouvelle enveloppe » as it is being answered. */
export interface NewEnvelopeDraft {
  /** What it is for: gives the icon, the colour and the categories. */
  template: EnvelopeTemplate | null
  name: string
  icon: string
  /** As typed. */
  target: string
  noTarget: boolean
  when: When | null
  /** The day of « Une date… ». */
  date: string
  /** As typed: what is set aside to begin with. */
  start: string
  /** The account chosen for it; null = chosen by itself. */
  startAccount: string | null
}

const EMPTY: NewEnvelopeDraft = {
  template: null,
  name: '',
  icon: 'piggy-bank',
  target: '',
  noTarget: false,
  when: null,
  date: '',
  start: '',
  startAccount: null,
}

/**
 * The answers of « Nouvelle enveloppe » and all that follows from them:
 * the steps left, why one cannot be left, the due day, what it means each
 * month, and the body « Créer » sends. `accountId` is the account it was
 * started from, offered first for « Déjà de côté ? ».
 */
export function useNewEnvelope(accountId?: string) {
  const today = currentDay()
  const [draft, setDraft] = useState(EMPTY)
  const categories = useQuery(categoriesQuery).data ?? []
  const free = useFree(true)
  const sources = [...free.sources].sort(
    (a, b) =>
      Number(b.accountId === accountId) - Number(a.accountId === accountId),
  )
  const source = free.ready
    ? (sources.find((own) => own.accountId === draft.startAccount) ??
      sources.find((own) => own.accountId === accountId) ??
      likelySource(sources))
    : undefined
  const typed = parseEurosToCents(draft.start)
  const startCents = source && typed !== null && typed > 0 ? typed : 0
  const targetCents = draft.noTarget ? null : parseEurosToCents(draft.target)
  const answers = {
    name: draft.name,
    noTarget: draft.noTarget,
    targetCents,
    when: draft.when,
    date: draft.date,
    startCents,
    freeCents: source?.cents ?? 0,
  }
  const dueDate = draft.noTarget
    ? null
    : dueDateOf(draft.when, draft.date, today)
  const paysFor = (draft.template?.categorySlugs ?? []).flatMap((slug) => {
    const found = categories.find((category) => category.slug === slug)
    return found ? [found] : []
  })
  const color = draft.template?.color ?? DEFAULT_CATEGORY_COLOR
  const body: CreateEnvelopeDto = {
    name: draft.name.trim(),
    icon: draft.icon,
    color,
    targetCents,
    dueDate,
    categoryIds: paysFor.map((category) => category.id),
    start:
      source && startCents > 0
        ? [{ accountId: source.accountId, amountCents: startCents }]
        : [],
  }
  return {
    today,
    draft,
    change: (patch: Partial<NewEnvelopeDraft>) =>
      setDraft((current) => ({ ...current, ...patch })),
    steps: stepsOf(draft.noTarget),
    errors: stepErrors(answers, today),
    color,
    targetCents,
    dueDate,
    monthlyFor: (due: string) => monthlyNeed(answers, today, due),
    sources,
    source,
    startCents,
    paysFor,
    body,
  }
}

export type NewEnvelope = ReturnType<typeof useNewEnvelope>
