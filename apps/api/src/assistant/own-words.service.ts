import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { eq, inArray } from 'drizzle-orm'
import { textIndexFor } from '#/common/encryption/user-text'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import { assistantWordsTable } from '#/database/schema'
import type { LearnWordDto } from './dto/word.dto'
import { readKnownNames, readShopsPaid } from './known-names'
import { COLUMN_OF, readOwnWords, type TaughtWord } from './own-words'
import type { KnownNames } from './reading/details'
import { ownKey, type OwnWordKind } from './reading/own-words'

/** What a word of that kind may name: what the user has, never archived. */
function has(known: KnownNames, kind: OwnWordKind, thing: string): boolean {
  if (kind === 'shop') {
    const shop = foldForMatch(thing)
    return known.shops.some((name) => foldForMatch(name) === shop)
  }
  const among = {
    account: known.accounts,
    category: known.categories,
    envelope: known.envelopes,
    person: known.people,
  }[kind]
  return among.some(({ id }) => id === thing)
}

/**
 * The user's own words (#1712): said by them after an answer that did not
 * know one, never guessed. Neither the word nor the question is logged.
 */
@Injectable()
export class OwnWordsService {
  constructor(private readonly database: DatabaseService) {}

  list(): Promise<TaughtWord[]> {
    return readOwnWords(this.database.db)
  }

  /** The shops a word can name: what the user paid, the latest first. */
  shops(): Promise<string[]> {
    return readShopsPaid(this.database.db)
  }

  /** Keeps what a word names, in the place of what it named before. */
  async learn({ word, kind, id: thing }: LearnWordDto): Promise<TaughtWord> {
    const key = ownKey(word)
    if (!key) throw new BadRequestException('Too common a word')
    return this.database.db.transaction(async (tx) => {
      if (!has(await readKnownNames(tx), kind, thing))
        throw new BadRequestException('Unknown thing')
      const isSame = (one: TaughtWord) => ownKey(one.word) === key
      const before = (await readOwnWords(tx)).filter(isSame)
      if (before.length > 0)
        await tx.delete(assistantWordsTable).where(
          inArray(
            assistantWordsTable.id,
            before.map(({ id }) => id),
          ),
        )
      await tx
        .insert(assistantWordsTable)
        .values({
          word,
          wordIndex: textIndexFor('assistant_words.word', word.toLowerCase()),
          [COLUMN_OF[kind]]: thing,
        })
        // Said twice at once: the first one stays.
        .onConflictDoNothing()
      return (await readOwnWords(tx)).find(isSame)!
    })
  }

  async forget(id: string): Promise<void> {
    const [gone] = await this.database.db
      .delete(assistantWordsTable)
      .where(eq(assistantWordsTable.id, id))
      .returning({ id: assistantWordsTable.id })
    if (!gone) throw new NotFoundException()
  }
}
