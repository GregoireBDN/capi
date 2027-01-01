import { foldForMatch } from '#/common/fold-for-match'
import { type Asked, capital } from '../answers/answer'
import { type Named, readName } from '../reading/names'
import { isAside } from '../reading/sought'
import { isKnownWord } from '../reading/spelling'
import { type Draft, DRAFT_PEOPLE_MAX } from './draft'

export type SaidPeople = Pick<Draft, 'personId' | 'otherIds' | 'personName'>

export const NOBODY: SaidPeople = {
  personId: null,
  otherIds: [],
  personName: null,
}

/** What joins the names of a list; the comma of « 12,50 » does not. */
const JOINS = /(^|\s)(?:avec|et|puis)(?=\s)|,(?=\s)|&/gi
/** « Avec Léa et moi », « Léa et elle ». */
const NO_NAME =
  /^(?:moi|toi|lui|elle|eux|nous|vous|on|je|tu|il|moitie|chacune?|aussi|non|oui)$/
const LETTERS = /^\p{L}[\p{L}'’-]+$/u

const firstWord = (text: string) => foldForMatch(text).split(' ')[0]

/** The contacts, also by the words the user taught for them. */
const contactsOf = ({ people, own }: Asked['known']): Named[] =>
  people.map(({ id, name }) => ({
    id,
    name,
    also: own.flatMap(({ kind, thing, said }) =>
      kind === 'person' && thing === id ? [said] : [],
    ),
  }))

/** Said by their first name or a word of the user's, never by a near one. */
function isSaid({ name, also = [] }: Named, chunk: string): boolean {
  const words = ` ${foldForMatch(chunk)} `
  return [firstWord(name), ...also].some((one) => words.includes(` ${one} `))
}

/** « Zoé hier »: a name that no contact has. */
function newName(chunk: string): string | null {
  const [word = ''] = chunk.trim().split(/\s/)
  const folded = foldForMatch(word)
  if (!LETTERS.test(word) || NO_NAME.test(folded)) return null
  return isAside(folded) || isKnownWord(folded) ? null : capital(word)
}

/**
 * Everyone a sentence names (#1936): « avec Léa et Hugo ». Someone who is
 * in no contact is kept by name beside the others, never left out without a
 * word; nobody when two contacts answer to the same name: it is asked.
 */
export function peopleSaid({
  question,
  details: { personId },
  known,
}: Pick<Asked, 'question' | 'details' | 'known'>): SaidPeople {
  const contacts = contactsOf(known)
  const ids: string[] = []
  const names: string[] = []
  let goesOn = false
  for (const chunk of question.replace(JOINS, '\n').split('\n')) {
    const said = contacts.filter((one) => isSaid(one, chunk))
    if (said.length > 0) {
      const one = said.length === 1 ? said[0] : readName(chunk, said)
      if (!one) return NOBODY
      ids.push(one.id)
      goesOn = true
      continue
    }
    const name = newName(chunk)
    if (name && (goesOn || isListed(question, chunk))) names.push(name)
    goesOn = name !== null
  }
  const [first, ...others] = [...new Set(ids)].slice(0, DRAFT_PEOPLE_MAX)
  if (!first) return { ...NOBODY, personId }
  return names.length > 1
    ? NOBODY
    : { personId: first, otherIds: others, personName: names.at(0) ?? null }
}

/** « Avec Zoé et Léa »: the list starts there. */
const isListed = (question: string, chunk: string) =>
  foldForMatch(question).includes(`avec ${firstWord(chunk)}`)

/** Their ids, the first one too. */
export const idsOf = ({ personId, otherIds }: Partial<SaidPeople>): string[] =>
  personId ? [personId, ...(otherIds ?? [])] : []

/** « Et Hugo aussi », « sans Hugo »: the same people, and him or not. */
export function peopleChanged(
  before: SaidPeople,
  said: SaidPeople,
  { adds, drops }: { readonly adds: boolean; readonly drops: boolean },
): SaidPeople {
  if (!adds && !drops) return said
  const [now, other] = [idsOf(before), idsOf(said)]
  const [personId = null, ...otherIds] = drops
    ? now.filter((id) => !other.includes(id))
    : [...new Set([...now, ...other])]
  return {
    personId,
    otherIds: otherIds.slice(0, DRAFT_PEOPLE_MAX),
    personName: said.personName ?? before.personName,
  }
}
