import { keysOf, USAGE_BLOCKS, USAGE_GESTURES, USAGE_SCREENS } from './usage'
import type {
  UsageBlock,
  UsageBlockage,
  UsageCause,
  UsageGesture,
  UsagePlatform,
  UsageScreen,
} from './usage'

/**
 * How the testers' counters read (#1683, the owner's « facile à évaluer en
 * fonction du nombre d'utilisateurs »). Pure rules, no word of a page:
 *
 * - a figure is « x sur N » with a goal beside it, never a percentage;
 * - one person more or less never makes a verdict;
 * - who came too recently, or refused, is set apart and never held against;
 * - a blockage counts by the people it stopped, not by how often.
 */

/** A tester as `GET /api/admin/usage` gives them. */
export interface TesterUsage {
  id: string
  /** First name. */
  name: string
  invitedOn: string
  joinedOn: string | null
  figuresOn: string | null
  refused: boolean
  days: readonly { day: string; platform: UsagePlatform; seconds: number }[]
  blocks: readonly (UsageBlockage & { day: string; times: number })[]
}

export interface UsageFigures {
  today: string
  testers: readonly TesterUsage[]
  counts: readonly {
    week: string
    kind: 'screen' | 'gesture'
    name: UsageScreen | UsageGesture
    platform: UsagePlatform
    people: number
  }[]
}

/** The days the figures look at, today included. */
export const READING_DAYS = 14
const WEEK = 7
/** « Viennent encore » is asked this long after the account was made. */
const STAY_DAYS = 14

/** Under this many people, no verdict. */
const FEWEST_PEOPLE = 3
/** From this share of the people on, a blockage is to be fixed. */
const FIX_SHARE = 0.3

/** What a tester has reached; 0 = invited, no account yet. */
export type Step = 0 | 1 | 2 | 3 | 4

export interface TesterDay {
  day: string
  minutes: number
}

export interface Tester {
  id: string
  name: string
  /** Their place among the testers: their colour everywhere. */
  order: number
  step: Step
  refused: boolean
  invitedOn: string
  joinedOn: string | null
  figuresOn: string | null
  /** Whole minutes a day, `READING_DAYS` long, today last. */
  minutes: readonly number[]
  /** Every day they came, the oldest first (the counters keep 3 months). */
  days: readonly TesterDay[]
  /** Where they use Capi most. */
  platform: UsagePlatform | null
  /** Their last day in Capi, in the time the counters are kept. */
  lastDay: string | null
  /** What they are stopped at now. */
  stop: UsageBlockage | null
}

const DAY_MS = 86_400_000
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS
/** Days from one calendar day to a later one. */
export const daysBetween = (from: string, to: string) =>
  dayNumber(to) - dayNumber(from)

export const sum = (numbers: readonly number[]) =>
  numbers.reduce((total, n) => total + n, 0)

/** The minutes of the last seven days. */
export const weekMinutes = (tester: Tester) => sum(tester.minutes.slice(-WEEK))

/** All their minutes since they came first. */
export const allMinutes = (tester: Tester) =>
  sum(tester.days.map((row) => row.minutes))

function stepOf(usage: TesterUsage): Step {
  const { joinedOn, figuresOn, days } = usage
  if (!joinedOn) return 0
  if (!figuresOn) return 1
  if (!days.some(({ day }) => day > figuresOn)) return 2
  const stayed = days.some(({ day }) => daysBetween(joinedOn, day) >= STAY_DAYS)
  return stayed ? 4 : 3
}

/** Every device together, a minute at least for a day they came. */
function daysOf(usage: TesterUsage): TesterDay[] {
  const time = new Map<string, number>()
  for (const { day, seconds } of usage.days)
    time.set(day, (time.get(day) ?? 0) + seconds)
  return [...time]
    .filter(([, seconds]) => seconds > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, seconds]) => ({
      day,
      minutes: Math.max(1, Math.round(seconds / 60)),
    }))
}

function minutesOf(days: readonly TesterDay[], today: string): number[] {
  const minutes = Array.from({ length: READING_DAYS }, () => 0)
  for (const row of days) {
    const at = READING_DAYS - 1 - daysBetween(row.day, today)
    if (at in minutes) minutes[at] = row.minutes
  }
  return minutes
}

function platformOf(usage: TesterUsage): UsagePlatform | null {
  const time = new Map<UsagePlatform, number>()
  for (const { platform, seconds } of usage.days)
    time.set(platform, (time.get(platform) ?? 0) + seconds)
  return [...time].sort((a, b) => b[1] - a[1]).at(0)?.[0] ?? null
}

/**
 * The blockages worth reading: of the last two weeks, and the first minutes
 * left only while no figure was put in since (going to one's bank for the
 * statement looks the same).
 */
function seenBlocks(usage: TesterUsage, today: string) {
  return usage.blocks.filter(
    ({ block, day }) =>
      daysBetween(day, today) < READING_DAYS &&
      !(block === 'welcome_left' && usage.figuresOn !== null),
  )
}

/**
 * What stops them now: their last blockage while no figure is in, or once
 * they have not come back since it.
 */
function stopOf(
  usage: TesterUsage,
  today: string,
  lastDay: string | null,
): UsageBlockage | null {
  const last = seenBlocks(usage, today).at(-1)
  if (!last || !usage.joinedOn) return null
  const away = lastDay === null || daysBetween(lastDay, today) >= WEEK
  const sinceThen = lastDay !== null && last.day < lastDay
  if (usage.figuresOn && (!away || sinceThen)) return null
  return { block: last.block, screen: last.screen, cause: last.cause }
}

export function testersOf({ testers, today }: UsageFigures): Tester[] {
  return testers.map((usage, order) => {
    const days = daysOf(usage)
    const lastDay = days.at(-1)?.day ?? null
    return {
      id: usage.id,
      name: usage.name,
      order,
      step: stepOf(usage),
      refused: usage.refused,
      invitedOn: usage.invitedOn,
      joinedOn: usage.joinedOn,
      figuresOn: usage.figuresOn,
      minutes: minutesOf(days, today),
      days,
      platform: platformOf(usage),
      lastDay,
      stop: stopOf(usage, today, lastDay),
    }
  })
}

export const VERDICTS = {
  good: 'Bien',
  watch: 'À surveiller',
  stuck: 'Ça bloque',
  early: 'Trop tôt',
} as const
export type Verdict = keyof typeof VERDICTS

export const READINGS = {
  active: { did: 'ont ouvert Capi cette semaine', share: 0.6 },
  account: { did: 'ont créé leur compte', share: 0.8 },
  figures: { did: 'ont ajouté leurs chiffres', share: 0.7 },
  back: { did: 'sont revenus un autre jour', share: 0.6 },
  stay: { did: 'viennent encore après 2 semaines', share: 0.5 },
} as const
export type ReadingId = keyof typeof READINGS

export interface Reading {
  id: ReadingId
  /** The figure as the end of a sentence: « 6 sur 10 … ». */
  did: string
  yes: readonly Tester[]
  no: readonly Tester[]
  /** Not yet, but they had little time: counted, never held against. */
  recent: readonly Tester[]
  /** Cannot have reached it yet: not counted. */
  early: readonly Tester[]
  /** Refused the counters where only the counters can tell: not counted. */
  refused: readonly Tester[]
  goal: number
  verdict: Verdict
}

/** The people a figure is « sur ». */
export const baseOf = ({ yes, no, recent }: Reading) =>
  yes.length + no.length + recent.length

function verdictOf({
  count,
  base,
  goal,
  recent,
}: Record<'count' | 'base' | 'goal' | 'recent', number>): Verdict {
  if (base < FEWEST_PEOPLE) return 'early'
  if (count >= goal) return 'good'
  if (count + recent >= goal) return 'early'
  return goal - count > Math.max(1, Math.round(base / 10)) ? 'stuck' : 'watch'
}

interface Rule {
  /** Told by the counters only: nobody knows for who refused them. */
  counted: boolean
  yes: (tester: Tester) => boolean
  /** False when they cannot have reached it yet. */
  ready?: (tester: Tester) => boolean
  /** Since when it was possible, and the days they are given. */
  since: (tester: Tester) => string | null
  patience: number
}

const RULES: Record<ReadingId, Rule> = {
  active: {
    counted: true,
    yes: (t) => weekMinutes(t) > 0,
    since: (t) => t.invitedOn,
    patience: 3,
  },
  account: {
    counted: false,
    yes: (t) => t.step >= 1,
    since: (t) => t.invitedOn,
    patience: 3,
  },
  figures: {
    counted: false,
    yes: (t) => t.step >= 2,
    since: (t) => t.joinedOn,
    patience: 2,
  },
  back: {
    counted: true,
    yes: (t) => t.step >= 3,
    since: (t) => t.figuresOn,
    patience: 4,
  },
  stay: {
    counted: true,
    yes: (t) => t.step >= 4,
    ready: (t) => t.joinedOn !== null,
    since: (t) => t.joinedOn,
    patience: STAY_DAYS + WEEK,
  },
}

export function readingOf(
  id: ReadingId,
  testers: readonly Tester[],
  today: string,
): Reading {
  const rule = RULES[id]
  const age = (t: Tester) => {
    const since = rule.since(t)
    return since === null ? null : daysBetween(since, today)
  }
  const tooSoon = (t: Tester) =>
    id === 'stay' && t.joinedOn !== null && (age(t) ?? 0) < STAY_DAYS
  const refused = testers.filter((t) => rule.counted && t.refused)
  const asked = testers.filter((t) => !refused.includes(t))
  const early = asked.filter(tooSoon)
  const base = asked.filter(
    (t) => !early.includes(t) && (rule.ready?.(t) ?? true),
  )
  const yes = base.filter(rule.yes)
  const not = base.filter((t) => !rule.yes(t))
  const recent = not.filter((t) => {
    const days = age(t)
    return days !== null && days < rule.patience
  })
  const goal = Math.ceil(READINGS[id].share * base.length)
  return {
    id,
    did: READINGS[id].did,
    yes,
    no: not.filter((t) => !recent.includes(t)),
    recent,
    early,
    refused,
    goal,
    verdict: verdictOf({
      count: yes.length,
      base: base.length,
      goal,
      recent: recent.length,
    }),
  }
}

/** The four steps, from the invitation on. */
export const journeyOf = (testers: readonly Tester[], today: string) =>
  (['account', 'figures', 'back', 'stay'] as const).map((id) =>
    readingOf(id, testers, today),
  )

/** The testers with an account who let themselves be counted. */
export const countedOf = (testers: readonly Tester[]) =>
  testers.filter((t) => t.step >= 1 && !t.refused)

export const BLOCK_KINDS = {
  fix: 'À corriger',
  follow: 'À surveiller',
  one: 'Un seul cas',
} as const
export type BlockKind = keyof typeof BLOCK_KINDS

export interface SeenBlock {
  id: UsageBlock
  name: string
  kind: BlockKind
  who: readonly Tester[]
  times: number
  causes: readonly { cause: UsageCause; screen: UsageScreen; times: number }[]
}

function kindOf(who: number, base: number): BlockKind {
  if (who <= 1) return 'one'
  return who / base >= FIX_SHARE ? 'fix' : 'follow'
}

/** What stopped the testers in two weeks, the most people first. */
export function blocksOf(
  figures: UsageFigures,
  testers: readonly Tester[],
): SeenBlock[] {
  const base = countedOf(testers).length
  const rows = figures.testers.flatMap((usage, i) =>
    seenBlocks(usage, figures.today).map((row) => ({
      ...row,
      tester: testers[i],
    })),
  )
  return keysOf(USAGE_BLOCKS)
    .map((id) => {
      const mine = rows.filter((row) => row.block === id)
      const who = [...new Set(mine.map((row) => row.tester))]
      const causes = new Map<string, SeenBlock['causes'][number]>()
      for (const { cause, screen, times } of mine) {
        const key = `${cause} ${screen}`
        const known = causes.get(key)?.times ?? 0
        causes.set(key, { cause, screen, times: known + times })
      }
      return {
        id,
        name: USAGE_BLOCKS[id],
        kind: kindOf(who.length, base),
        who,
        times: sum(mine.map((row) => row.times)),
        causes: [...causes.values()].sort((a, b) => b.times - a.times),
      }
    })
    .filter((block) => block.who.length > 0)
    .sort((a, b) => b.who.length - a.who.length || b.times - a.times)
}

/** The week's minutes per person who came: their mean, the least, the most. */
export function timeOf(testers: readonly Tester[]) {
  const all = testers
    .map(weekMinutes)
    .filter((n) => n > 0)
    .sort((a, b) => a - b)
  return {
    people: all.length,
    mean: Math.round(sum(all) / (all.length || 1)),
    least: all[0] ?? 0,
    most: all.at(-1) ?? 0,
  }
}

export interface SharedDay extends TesterDay {
  /** Who came, the longest first. */
  who: readonly { tester: Tester; minutes: number }[]
}

/** Every day from the first one anyone came, today first. */
export function daysTogether(
  testers: readonly Tester[],
  today: string,
): SharedDay[] {
  const first = testers.flatMap((t) => t.days.slice(0, 1).map((row) => row.day))
  const start = [today, ...first].sort()[0]
  return Array.from({ length: daysBetween(start, today) + 1 }, (_, ago) => {
    const day = new Date((dayNumber(today) - ago) * DAY_MS)
      .toISOString()
      .slice(0, 10)
    const who = testers
      .flatMap((tester) =>
        tester.days
          .filter((row) => row.day === day)
          .map(({ minutes }) => ({ tester, minutes })),
      )
      .sort((a, b) => b.minutes - a.minutes)
    return { day, minutes: sum(who.map((row) => row.minutes)), who }
  })
}

/** The pages everyone goes through say nothing: they are not shown. */
const PASSING: readonly UsageScreen[] = ['welcome', 'sign_in']

/**
 * How many people opened each page or did each gesture in a week, the best
 * of this one and the last. Someone on two devices counts on each platform:
 * the highest is read, never the sum, and never more than the testers.
 */
function peopleFor<T extends UsageScreen | UsageGesture>(
  names: readonly T[],
  counts: UsageFigures['counts'],
  base: number,
): { name: T; people: number }[] {
  const best = (name: T) =>
    Math.max(
      0,
      ...counts.filter((row) => row.name === name).map((row) => row.people),
    )
  return names
    .map((name) => ({ name, people: Math.min(base, best(name)) }))
    .sort((a, b) => b.people - a.people)
}

export const screensOf = ({ counts }: UsageFigures, base: number) =>
  peopleFor(
    keysOf(USAGE_SCREENS).filter((name) => !PASSING.includes(name)),
    counts.filter((row) => row.kind === 'screen'),
    base,
  )

export const gesturesOf = ({ counts }: UsageFigures, base: number) =>
  peopleFor(
    keysOf(USAGE_GESTURES),
    counts.filter((row) => row.kind === 'gesture'),
    base,
  )

export const NEEDS = {
  help: 'À aider',
  gone: 'Ne viennent plus',
  fresh: 'Viennent d’arriver',
  going: 'Ça roule',
  waiting: 'Pas encore venus',
  refused: 'Pas comptés',
} as const
export type Need = keyof typeof NEEDS

/** Which people to look at first. */
export function needOf(tester: Tester, today: string): Need {
  const { step, joinedOn } = tester
  if (step === 0 || joinedOn === null) return 'waiting'
  if (tester.stop) return 'help'
  if (step === 1)
    return daysBetween(joinedOn, today) < RULES.figures.patience
      ? 'fresh'
      : 'help'
  if (tester.refused) return 'refused'
  return weekMinutes(tester) > 0 ? 'going' : 'gone'
}
