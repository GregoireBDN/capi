import { NotificationEmail } from '#/email'
import type { AlertItem } from './alerts/alerts.service'
import { almostMessage, overMessage } from './alerts/budget-alerts'
import { consentMessage } from './alerts/bank-consent-alerts'
import { expiringMessage } from './alerts/gift-card-alerts'
import {
  expectedMessage,
  priceMessage,
  renewalMessage,
} from './alerts/subscription-alerts'
import {
  NOTICE_NOTIFICATION_KIND,
  type NoticeFacts,
  noticeMessage,
} from './friend-notices.service'
import { noticeEmail } from './notification-email'
import type { NoticeClaim } from './notification-hooks'
import {
  SECURITY_NOTIFICATION_KIND,
  securityMessage,
} from './security-notices.service'

const APP = 'https://capi.exemple.test'

/**
 * The email of every notification Capi sends, with synthetic data, for
 * `pnpm --filter @capi/api email:preview` (`src/email-preview.ts`). Here and
 * not in `email/`, which notifications sends through (#1151). The messages
 * of this domain are the ones the API writes; those written by the
 * dashboard, crypto and money owed, which import this one, are copied.
 */
export const NOTIFICATION_EMAIL_PREVIEWS = {
  // Entre amis, every figure invented
  'ami-demande': asked([{ title: 'Restaurant', bookedOn: '2026-11-19' }]),
  // Written by a job that cannot read the title (#750).
  'ami-demande-sans-nom': asked([{ title: '', bookedOn: '2026-11-19' }]),
  'ami-demande-plusieurs': asked([
    { title: 'Restaurant', bookedOn: '2026-11-19' },
    {
      title: 'Week-end à la mer avec toute la bande',
      bookedOn: '2026-11-21',
      amountCents: 14250,
      remainingCents: 9250,
    },
    { title: 'Taxi', bookedOn: '2026-11-21', amountCents: 1180 },
  ]),
  'ami-rembourse': friend('friend_repaid', [
    { title: 'Cinéma', bookedOn: '2026-11-02', fullyRepaid: true },
  ]),
  'ami-rembourse-partie': friend('friend_repaid', [
    { title: 'Dîner', bookedOn: '2026-11-14', repaidCents: 1000 },
  ]),
  'ami-depense-ajoutee': friend('shared_expense_added', [
    { title: 'Restaurant', bookedOn: '2026-11-19' },
  ]),
  'ami-depenses-ajoutees': friend('shared_expense_added', [
    { title: 'Restaurant', bookedOn: '2026-11-19' },
    { title: 'Courses', bookedOn: '2026-11-21', amountCents: 3140 },
  ]),
  'ami-depense-contestee': friend('shared_expense_disputed', [
    {
      title: 'Taxi',
      bookedOn: '2026-11-12',
      amountCents: 1180,
      disputeNote: 'Déjà payé en liquide',
    },
  ]),
  'ami-lien-demande': friend('link_requested'),
  'ami-lien-accepte': friend('link_accepted'),
  'ami-a-rejoint-capi': friend('invitation_accepted'),
  'ami-budget-invitation': friend('shared_budget_invited'),
  'ami-budget-rejoint': friend('shared_budget_joined'),
  'ami-budget-quitte': friend('shared_budget_left'),
  // Rappels
  'rappel-journee': email('note_my_day', {
    title: 'Noter ma journée',
    body: 'Une dépense aujourd’hui ? Note-la en 10 s',
  }),
  'rappel-releve': email('statement_to_import', {
    title: 'Relevé à importer',
    body: 'Dernier relevé au 12 novembre',
  }),
  'rappel-banque': email(
    'bank_consent',
    consentMessage([{ ...item(null), ended: false, days: 7 }]),
  ),
  'rappel-cloture': email('close_month', {
    title: 'Clôturer le mois',
    body: 'Clôturer novembre',
  }),
  'rappel-budget': email('prepare_budget', {
    title: 'Préparer le budget',
    body: 'Préparer le budget de décembre',
  }),
  'rappel-operations': email('to_review', {
    title: 'Opérations à revoir',
    body: '3 opérations à revoir',
  }),
  'rappel-remboursements': email('repayments_to_link', {
    title: 'Remboursements à lier',
    body: '2 remboursements à lier',
  }),
  // Budget
  'budget-depasse': email('budget_over', overMessage([item('Courses')])),
  'budget-presque': email(
    'budget_almost_reached',
    almostMessage([item('Courses')]),
  ),
  'budget-en-avance': email('ahead_of_month', {
    title: 'En avance sur le mois',
    body: 'Tu dépenses plus vite que le mois',
  }),
  'budget-fin-de-mois': email('month_end_below_threshold', {
    title: 'Fin de mois sous le seuil',
    body: 'Fin de mois : sous ton seuil',
  }),
  'budget-enveloppe-remplie': email('envelope_filled', {
    title: 'Enveloppe remplie',
    body: 'Vacances : objectif atteint',
  }),
  'budget-enveloppe-echeance': email('envelope_due', {
    title: 'Échéance d’enveloppe',
    body: 'Vacances : il reste 15 jours',
  }),
  'budget-carte-cadeau': email(
    'gift_card_expiring',
    expiringMessage([{ ...item('Carte Librairie'), days: 14 }]),
  ),
  // Abonnements
  'abonnement-demain': email('debit_tomorrow', {
    title: 'Prélèvement demain',
    body: 'Demain : Électricité',
  }),
  'abonnement-pas-arrive': email(
    'expected_not_arrived',
    expectedMessage([item('Internet')]),
  ),
  'abonnement-prix': email('price_changed', priceMessage([item('Musique')])),
  'abonnement-nouveau': email('subscription_detected', {
    title: 'Nouvel abonnement',
    body: 'Un abonnement détecté',
  }),
  'abonnement-renouvellement': email(
    'prepaid_renewal',
    renewalMessage([{ ...item('Assurance'), days: 5 }]),
  ),
  // Placements
  'placement-valeurs': email('investment_values', {
    title: 'Valeurs des placements',
    body: '2 placements à mettre à jour',
  }),
  'placement-prix-crypto': email('crypto_prices_stale', {
    title: 'Prix crypto en retard',
    body: 'Dernière mise à jour lundi',
  }),
  'placement-portefeuille': email('wallet_sync_failed', {
    title: 'Portefeuille non synchronisé',
    body: 'Un portefeuille n’a pas pu se mettre à jour',
  }),
  // Sécurité
  'securite-connexion': security({
    kind: 'new_sign_in',
    device: 'Chrome · macOS',
  }),
  'securite-mot-de-passe': security({ kind: 'password_changed' }),
  'securite-sans-mot-de-passe-ajoutee': security({ kind: 'passkey_added' }),
  'securite-sans-mot-de-passe-retiree': security({ kind: 'passkey_removed' }),
  'securite-authentificateur-ajoute': security({ kind: 'totp_added' }),
  'securite-authentificateur-retire': security({ kind: 'totp_removed' }),
  'securite-codes-nouveaux': security({ kind: 'recovery_codes_renewed' }),
  'securite-code-servi': security({ kind: 'recovery_code_used' }),
  'securite-google-lie': security({ kind: 'google_linked' }),
  'securite-google-delie': security({ kind: 'google_unlinked' }),
  'securite-jeton': security({ kind: 'access_token_created' }),
  'securite-assistant': security({ kind: 'connection_approved' }),
  // Several at once
  'resume-du-jour': email('digest', {
    title: 'Résumé du jour',
    body: 'Budget dépassé\nOpérations à revoir\nNouvel abonnement',
  }),
}

function item(name: string | null): AlertItem {
  return { subject: 'exemple', name, url: '/dashboard' }
}

function email(
  kind: string,
  message: Parameters<typeof noticeEmail>[1] & { url?: string },
  claims: NoticeClaim[] = [],
) {
  return NotificationEmail({
    ...noticeEmail(kind, message, claims),
    openUrl: `${APP}${message.url ?? '/dashboard'}`,
    unsubscribeUrl: kind.startsWith('security_')
      ? undefined
      : `${APP}/ne-plus-recevoir?u=exemple&k=${kind}&t=exemple`,
  })
}

function security(event: Parameters<typeof securityMessage>[0]) {
  return email(SECURITY_NOTIFICATION_KIND[event.kind], securityMessage(event))
}

/** An invented expense of 24,60 €, nothing repaid unless said. */
function claim(change: Partial<NoticeClaim>): NoticeClaim {
  const amountCents = change.amountCents ?? 2460
  return {
    title: '',
    bookedOn: '2026-11-19',
    fullyRepaid: false,
    amountCents,
    repaidCents: amountCents,
    remainingCents: amountCents,
    disputeNote: null,
    ...change,
  }
}

function friend(
  kind: NoticeFacts['kind'],
  changes: Partial<NoticeClaim>[] = [],
) {
  const claims = changes.map(claim)
  return email(
    NOTICE_NOTIFICATION_KIND[kind],
    noticeMessage({ kind, name: 'Alex', contactId: 'exemple', claims }),
    claims,
  )
}

/** As `repaymentMessage` of money owed writes it. */
function asked(changes: Partial<NoticeClaim>[]) {
  return email(
    'repayment_requested',
    { title: 'Alex te demande un remboursement', url: '/owed/exemple' },
    changes.map(claim),
  )
}
