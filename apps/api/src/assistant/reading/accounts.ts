import { foldForMatch } from '#/common/fold-for-match'
import type { AccountType } from '#/database/schema'
import { ACCOUNT_WORDS } from './account-words'
import { lettersSaid, type Named, readName, wordsOf } from './names'
import { type OwnWord, takeOwn } from './own-words'
import type { Sentence } from './sentence'
import { isKnownWord } from './spelling'

/** An account of the user, with its type: « ma carte resto » says it. */
export interface NamedAccount extends Named {
  readonly type: AccountType
  /** « Mon compte CIC ». */
  readonly institution?: string | null
}

/** One account, or every one of a type (« mes livrets »); never both. */
export interface SaidAccount {
  readonly accountId: string | null
  readonly accountType: AccountType | null
  /** The words that say it, folded. */
  readonly words: string | null
}

const NONE: SaidAccount = { accountId: null, accountType: null, words: null }
const one = (account: NamedAccount, words: string): SaidAccount => ({
  accountId: account.id,
  accountType: null,
  words,
})

/** Said whole: « livret A », « compte courant ». The longest name first. */
function takeWhole(sentence: Sentence, accounts: readonly NamedAccount[]) {
  const byLength = [...accounts].sort((a, b) => b.name.length - a.name.length)
  return byLength.find(({ name }) => {
    const words = foldForMatch(name)
    return words !== '' && sentence.takeWords(words)
  })
}

/** « Livret » says none of the livrets, « LDD » says the LDDS. */
const GENERIC = /^(?:livrets?|comptes?|epargne|mon|ma|le|ce|du|au|cartes?)$/

/** What sets an account apart from the others of its type, once said. */
function mostSaid(words: string, accounts: readonly NamedAccount[]) {
  const said = wordsOf(
    words
      .split(' ')
      .filter((word) => !GENERIC.test(word))
      .join(' '),
  )
  const scored = accounts
    .map((account) => ({
      account,
      letters: Math.max(
        lettersSaid(said, account.name),
        account.institution ? lettersSaid(said, account.institution) : 0,
      ),
    }))
    .sort((a, b) => b.letters - a.letters)
  const [first, second] = scored
  return first && first.letters > (second?.letters ?? 0) ? first.account : null
}

/** The bank said beside an account is no shop to look for. */
function dropInstitutions(
  sentence: Sentence,
  accounts: readonly NamedAccount[],
) {
  for (const { institution } of accounts)
    if (institution) sentence.takeWords(foldForMatch(institution))
}

/** By its type: « ma carte resto », « mon livret », « mon compte CIC ». */
function takeByType(
  sentence: Sentence,
  accounts: readonly NamedAccount[],
): SaidAccount | null {
  for (const [accountType, words] of ACCOUNT_WORDS) {
    const before = sentence.left
    const said = sentence.take(words)?.[0]
    if (!said) continue
    const ofType = accounts.filter(({ type }) => type === accountType)
    const apart = ofType.length > 1 ? mostSaid(before, ofType) : ofType[0]
    dropInstitutions(sentence, accounts)
    return apart
      ? one(apart, said)
      : { accountId: null, accountType, words: said }
  }
  return null
}

/** The account a sentence is about, and takes the words that say it out. */
export function takeAccount(
  sentence: Sentence,
  accounts: readonly NamedAccount[],
  own: readonly OwnWord[],
): SaidAccount {
  const theirs = takeOwn(sentence, own, ['account'])
  if (theirs)
    return { accountId: theirs.thing, accountType: null, words: theirs.said }
  const whole = takeWhole(sentence, accounts)
  if (whole) return one(whole, foldForMatch(whole.name))
  const byType = takeByType(sentence, accounts)
  if (byType) return byType
  // « Restaurant » alone is no account, « ledger » is one.
  const names = sentence.left.split(' ').filter((word) => !isKnownWord(word))
  const part = readName(names.join(' '), accounts)
  return part ? one(part, part.name) : NONE
}
