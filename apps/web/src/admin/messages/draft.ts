import {
  ANNOUNCEMENT_LENGTHS,
  ANNOUNCEMENT_AUDIENCES,
  USUAL_AUDIENCE,
  concerns,
} from '@capi/shared/announcements'
import type {
  AnnouncementAudience,
  AnnouncementImage,
  AnnouncementKind,
  AnnouncementPage,
  AnnouncementRepeat,
} from '@capi/shared/announcements'
import { addDays, daysBetween } from '@capi/shared/days'
import type {
  AnnouncementPersonDto,
  CreateAnnouncementDto,
} from '#/api/types.gen'
import { dayAndMonth } from '../charts/days'
import { persons } from '../pages/persons'

/** A message being made (#1850): what the page's few rows set. */
export interface Draft {
  kind: AnnouncementKind
  title: string
  body: string
  page: AnnouncementPage | null
  image: AnnouncementImage | null
  audience: AnnouncementAudience
  /** Ticked one by one, for « Choisir ». */
  picked: readonly string[]
  repeat: AnnouncementRepeat
  /** None: from now. */
  startsOn: string | null
  /** For so many days, or until a day chosen on the calendar. */
  length: number | string
}

export const draftOf = (kind: AnnouncementKind): Draft => ({
  kind,
  title: '',
  body: '',
  page: null,
  image: null,
  audience: USUAL_AUDIENCE[kind],
  picked: [],
  repeat: 'once',
  startsOn: null,
  length: 7,
})

/** Another kind keeps the days and how often, and is for its own people. */
export const withKind = (draft: Draft, kind: AnnouncementKind): Draft => ({
  ...draft,
  kind,
  audience: draft.audience === 'picked' ? 'picked' : USUAL_AUDIENCE[kind],
})

export const startOf = ({ startsOn }: Draft, today: string) => startsOn ?? today

/** The last day it is shown. */
export function endOf(draft: Draft, today: string): string {
  const start = startOf(draft, today)
  if (typeof draft.length === 'number') return addDays(start, draft.length - 1)
  // Its first day moved past the last one chosen: that day only.
  return draft.length < start ? start : draft.length
}

/** Who it is for, exactly as the API will find them. */
export const audienceOf = (
  draft: Draft,
  people: readonly AnnouncementPersonDto[],
): AnnouncementPersonDto[] =>
  people.filter((person) =>
    concerns(
      draft,
      person,
      draft.audience === 'away'
        ? person.away
        : draft.picked.includes(person.id),
    ),
  )

export function toSend(draft: Draft, today: string): CreateAnnouncementDto {
  const { kind, audience, repeat } = draft
  const written = kind === 'text'
  return {
    kind,
    title: written ? draft.title.trim() : null,
    body: (written && draft.body.trim()) || null,
    page: written ? draft.page : null,
    image: (written && draft.image?.src) || null,
    audience,
    people: audience === 'picked' ? [...draft.picked] : [],
    repeat,
    startsOn: startOf(draft, today),
    endsOn: endOf(draft, today),
  }
}

export const audienceName = (
  audience: AnnouncementAudience,
  people: number,
): string =>
  audience === 'picked' ? persons(people) : ANNOUNCEMENT_AUDIENCES[audience]

/** « Maintenant », « Demain », « Le 15 janvier ». */
export function startName(draft: Draft, today: string): string {
  const ahead = daysBetween(today, startOf(draft, today))
  if (ahead <= 0) return 'Maintenant'
  return ahead === 1 ? 'Demain' : `Le ${dayAndMonth(startOf(draft, today))}`
}

/** « 1 semaine », « Jusqu’au 15 janvier ». */
export function lengthName(draft: Draft, today: string): string {
  const known = ANNOUNCEMENT_LENGTHS.find(({ days }) => days === draft.length)
  return known?.name ?? `Jusqu’au ${dayAndMonth(endOf(draft, today))}`
}
