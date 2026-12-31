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
import { claimLines } from './notification-text'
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
  // Entre amis
  'ami-demande': asked([{ title: 'Restaurant', bookedOn: '2026-11-19' }]),
  'ami-demande-autre-nom': asked([
    { title: 'Brasserie du Marché', bookedOn: '2026-11-19' },
  ]),
  // Written by a job that cannot read the title (#750).
  'ami-demande-sans-nom': asked([{ title: '', bookedOn: '2026-11-19' }]),
  'ami-demande-plusieurs': asked([
    { title: 'Restaurant', bookedOn: '2026-11-19' },
    { title: 'Brasserie du Marché', bookedOn: '2026-11-21' },
    { title: 'Taxi', bookedOn: '2026-11-21' },
  ]),
  'ami-rembourse': friend({
    kind: 'friend_repaid',
    claims: [{ title: 'Cinéma', bookedOn: '2026-11-02', fullyRepaid: true }],
  }),
  'ami-rembourse-partie': friend({
    kind: 'friend_repaid',
    claims: [{ title: 'Dîner', bookedOn: '2026-11-14', fullyRepaid: false }],
  }),
  'ami-depense-ajoutee': friend({
    kind: 'shared_expense_added',
    claims: [{ title: 'Restaurant', bookedOn: '2026-11-19' }],
  }),
  'ami-depenses-ajoutees': friend({
    kind: 'shared_expense_added',
    claims: [
      { title: 'Restaurant', bookedOn: '2026-11-19' },
      { title: 'Courses', bookedOn: '2026-11-21' },
    ],
  }),
  'ami-depense-contestee': friend({
    kind: 'shared_expense_disputed',
    claims: [{ title: 'Taxi', bookedOn: '2026-11-12' }],
  }),
  'ami-lien-demande': friend({ kind: 'link_requested', contactId: null }),
  'ami-lien-accepte': friend({ kind: 'link_accepted' }),
  'ami-a-rejoint-capi': friend({ kind: 'invitation_accepted' }),
  'ami-budget-invitation': friend({ kind: 'shared_budget_invited' }),
  'ami-budget-rejoint': friend({ kind: 'shared_budget_joined' }),
  'ami-budget-quitte': friend({ kind: 'shared_budget_left' }),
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
) {
  return NotificationEmail({
    ...noticeEmail(kind, message),
    openUrl: `${APP}${message.url ?? '/dashboard'}`,
    unsubscribeUrl: kind.startsWith('security_')
      ? undefined
      : `${APP}/ne-plus-recevoir?u=exemple&k=${kind}&t=exemple`,
  })
}

function security(event: Parameters<typeof securityMessage>[0]) {
  return email(SECURITY_NOTIFICATION_KIND[event.kind], securityMessage(event))
}

function friend(facts: Partial<NoticeFacts> & Pick<NoticeFacts, 'kind'>) {
  return email(
    NOTICE_NOTIFICATION_KIND[facts.kind],
    noticeMessage({ name: 'Alex', contactId: 'exemple', claims: [], ...facts }),
  )
}

/** As `repaymentMessage` of money owed writes it. */
function asked(claims: Parameters<typeof claimLines>[0]) {
  return email('repayment_requested', {
    title: 'Alex te demande un remboursement',
    body: claimLines(claims),
    url: '/owed/exemple',
  })
}
