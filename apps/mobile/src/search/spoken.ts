import { leftOutWords } from '@capi/shared/conversation-words'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { givenName } from '@capi/shared/given-files'
import type { Answered } from '@capi/shared/given-files'
import { formatCents } from '@capi/shared/money'
import { entryWords } from '@capi/shared/prepared-entry'
import type { AssistantReplyDto } from '#/api/types.gen'

export const heard = (words: readonly (string | null | undefined)[]): string =>
  words.filter(Boolean).join(', ').replaceAll(HIDDEN_AMOUNT, 'montant masqué')

/** What VoiceOver says of an answer as it comes. */
export function spoken({
  title,
  amountCents,
  caption,
  read,
  prepared,
}: AssistantReplyDto): string {
  const entry = prepared && entryWords(prepared)
  const amount = amountCents === null ? null : formatCents(amountCents)
  return heard([
    title,
    amount,
    caption,
    entry?.kind,
    entry?.figure,
    entry?.under,
    leftOutWords(read.unused),
  ])
}

/** The same of files (#1676), once each is looked at; null until then. */
export function spokenFiles(rows: readonly Answered[]): string | null {
  if (rows.some(({ answer }) => answer.kind === 'reading')) return null
  return heard(
    rows.flatMap(({ given, answer }) =>
      answer.kind === 'known'
        ? [answer.title, answer.big, answer.under]
        : [
            givenName(given.file),
            answer.kind === 'refused' ? answer.reason : 'pas de réponse',
          ],
    ),
  )
}
