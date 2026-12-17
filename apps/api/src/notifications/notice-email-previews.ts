import { NotificationEmail } from '#/email'
import {
  NOTICE_NOTIFICATION_KIND,
  type NoticeFacts,
  noticeMessage,
} from './friend-notices.service'

const APP = 'https://capi.exemple.test'

/**
 * What a linked friend did (#580), in the words the API writes, for
 * `pnpm --filter @capi/api email:preview` (`src/email-preview.ts`). Here and
 * not in `email/`, which notifications sends through (#1151).
 */
export const NOTICE_EMAIL_PREVIEWS = {
  'ami-lien-demande': friendEmail({ kind: 'link_requested', contactId: null }),
  'ami-lien-accepte': friendEmail({ kind: 'link_accepted' }),
  'ami-a-rejoint-capi': friendEmail({ kind: 'invitation_accepted' }),
  'ami-depenses-ajoutees': friendEmail({
    kind: 'shared_expense_added',
    claims: [
      { title: 'Restaurant', bookedOn: '2026-11-19' },
      { title: 'Courses', bookedOn: '2026-11-21' },
    ],
  }),
  'ami-depense-contestee': friendEmail({
    kind: 'shared_expense_disputed',
    claims: [{ title: 'Taxi', bookedOn: '2026-11-12' }],
  }),
  'ami-rembourse': friendEmail({
    kind: 'friend_repaid',
    claims: [{ title: 'Cinéma', bookedOn: '2026-11-02', fullyRepaid: true }],
  }),
  'ami-rembourse-partie': friendEmail({
    kind: 'friend_repaid',
    claims: [{ title: 'Dîner', bookedOn: '2026-11-14', fullyRepaid: false }],
  }),
  'ami-budget-invitation': friendEmail({ kind: 'shared_budget_invited' }),
  'ami-budget-rejoint': friendEmail({ kind: 'shared_budget_joined' }),
  'ami-budget-quitte': friendEmail({ kind: 'shared_budget_left' }),
}

function friendEmail(facts: Partial<NoticeFacts> & Pick<NoticeFacts, 'kind'>) {
  const message = noticeMessage({
    name: 'Alex',
    contactId: 'exemple',
    claims: [],
    ...facts,
  })
  return NotificationEmail({
    title: message.title,
    lines: message.body ? message.body.split('\n') : [],
    openUrl: `${APP}${message.url}`,
    unsubscribeUrl: `${APP}/ne-plus-recevoir?u=exemple&k=${NOTICE_NOTIFICATION_KIND[facts.kind]}&t=exemple`,
  })
}
