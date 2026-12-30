/**
 * The usage counters of the testers (#1523), and nothing else: closed lists
 * of names, and how an answer of the API reads as a gesture done or as a
 * blockage. The web and the phone app send only these names, the API and the
 * database refuse any other, so no amount, label or typed text can get in.
 *
 * Plain TypeScript with no dependency: the API requires the compiled copy
 * (`dist/usage.js`), the apps import this file.
 */

/** Where Capi was opened. */
export const USAGE_PLATFORMS = ['app', 'web_phone', 'web_computer'] as const
export type UsagePlatform = (typeof USAGE_PLATFORMS)[number]

/** The platforms, in the words the owner reads. */
export const USAGE_PLACES: Readonly<Record<UsagePlatform, string>> = {
  app: 'App',
  web_phone: 'Site, téléphone',
  web_computer: 'Site, ordinateur',
}

/** The pages, in the words the owner reads on the admin site. */
export const USAGE_SCREENS = {
  home: 'Accueil',
  operations: 'Opérations',
  statements: 'Relevés',
  budget: 'Budget',
  subscriptions: 'Abonnements',
  wealth: 'Patrimoine',
  envelopes: 'Enveloppes',
  owed: 'Dépenses partagées',
  reviews: 'Bilans',
  forecast: 'Prévision',
  flow: 'Répartition',
  salary: 'Salaire',
  documents: 'Documents',
  todo: 'À faire',
  assistants: 'Assistants',
  settings: 'Réglages',
  welcome: 'Premières minutes',
  sign_in: 'Se connecter',
} as const
export type UsageScreen = keyof typeof USAGE_SCREENS

/** What someone comes to Capi to do. */
export const USAGE_GESTURES = {
  statement_added: 'Ajouter un relevé',
  bank_linked: 'Relier sa banque',
  account_added: 'Ajouter un compte',
  operation_changed: 'Changer une opération',
  expense_noted: 'Noter une dépense',
  budget_set: 'Régler un budget',
  subscription_followed: 'Suivre un abonnement',
  expense_shared: 'Partager une dépense',
  envelope_made: 'Créer une enveloppe',
  document_filed: 'Ranger un document',
  month_closed: 'Clôturer un mois',
} as const
export type UsageGesture = keyof typeof USAGE_GESTURES

/** What stops someone. */
export const USAGE_BLOCKS = {
  statement_refused: 'Relevé refusé',
  welcome_left: 'Début abandonné',
  sign_in_failed: 'Connexion ratée',
  page_failed: 'Page en erreur',
  action_failed: 'Pas enregistré',
} as const
export type UsageBlock = keyof typeof USAGE_BLOCKS

/** Why, as far as Capi knows. */
export const USAGE_CAUSES = {
  // A statement refused.
  format_unknown: 'Format inconnu',
  pdf_unknown: 'PDF d’une autre banque',
  pdf_scanned: 'PDF scanné',
  file_locked: 'PDF avec mot de passe',
  file_too_big: 'Fichier trop gros',
  file_unreadable: 'Fichier mal lu',
  // The first minutes left, on which screen.
  at_ways: 'Au choix du départ',
  at_guide: 'Au guide de la banque',
  at_bank: 'À la liaison avec la banque',
  at_reading: 'À la lecture du relevé',
  at_accounts: 'Aux comptes trouvés',
  at_balance: 'Au solde à taper',
  at_month: 'À « Ton mois »',
  at_needs: 'Au choix des besoins',
  at_code: 'Au code anti-oubli',
  // A sign-in failed.
  password_wrong: 'Mauvais mot de passe',
  second_step_wrong: 'Mauvais code',
  // A page or an action failed.
  server_error: 'Erreur de Capi',
  too_many_tries: 'Trop d’essais',
  no_answer: 'Capi n’a pas répondu',
  refused: 'Capi a refusé',
} as const
export type UsageCause = keyof typeof USAGE_CAUSES

/** The causes a blockage may have; any other pair is refused. */
export const CAUSES_OF: Readonly<Record<UsageBlock, readonly UsageCause[]>> = {
  statement_refused: [
    'format_unknown',
    'pdf_unknown',
    'pdf_scanned',
    'file_locked',
    'file_too_big',
    'file_unreadable',
  ],
  welcome_left: [
    'at_ways',
    'at_guide',
    'at_bank',
    'at_reading',
    'at_accounts',
    'at_balance',
    'at_month',
    'at_needs',
    'at_code',
  ],
  sign_in_failed: ['password_wrong', 'second_step_wrong'],
  page_failed: ['server_error', 'too_many_tries', 'no_answer'],
  action_failed: ['server_error', 'too_many_tries', 'no_answer', 'refused'],
}

export const keysOf = <T extends object>(record: T) =>
  Object.keys(record) as (keyof T)[]

/** A blockage as the apps send it. */
export interface UsageBlockage {
  block: UsageBlock
  screen: UsageScreen
  cause: UsageCause
}

/** Foreground seconds one request may carry; the apps send every minute. */
export const USAGE_MAX_SECONDS = 120
/** Blockages one request may carry. */
export const USAGE_MAX_BLOCKAGES = 20
/** How long rows with a name are kept, and the counts without one. */
export const USAGE_NAMED_MONTHS = 3
export const USAGE_COUNT_MONTHS = 13

/** The screen of an address, the same in the web app and the phone app. */
const SCREEN_OF_PATH: readonly (readonly [string, UsageScreen])[] = [
  ['/dashboard', 'home'],
  ['/transactions', 'operations'],
  ['/spending', 'operations'],
  ['/to-confirm', 'operations'],
  ['/review', 'operations'],
  ['/import', 'statements'],
  ['/importes', 'statements'],
  ['/budget', 'budget'],
  ['/shared-budgets', 'budget'],
  ['/subscriptions', 'subscriptions'],
  ['/accounts', 'wealth'],
  ['/net-worth', 'wealth'],
  ['/savings', 'wealth'],
  ['/crypto', 'wealth'],
  ['/envelopes', 'envelopes'],
  ['/reserves', 'envelopes'],
  ['/owed', 'owed'],
  ['/month-review', 'reviews'],
  ['/year-review', 'reviews'],
  ['/forecast', 'forecast'],
  ['/money-flow', 'flow'],
  ['/salary', 'salary'],
  ['/documents', 'documents'],
  ['/filing', 'documents'],
  ['/todo', 'todo'],
  ['/assistants', 'assistants'],
  ['/settings', 'settings'],
  ['/categories', 'settings'],
  ['/rules', 'settings'],
  ['/profile', 'settings'],
  ['/bienvenue', 'welcome'],
  ['/auth', 'sign_in'],
  ['/connexion', 'sign_in'],
]

/** The page an address belongs to, null for one that is not counted. */
export function usageScreenOf(path: string): UsageScreen | null {
  if (path === '/') return 'home'
  const found = SCREEN_OF_PATH.find(
    ([prefix]) => path === prefix || path.startsWith(`${prefix}/`),
  )
  return found ? found[1] : null
}

/** The writes that are a gesture once they worked. */
const GESTURE_OF_CALL: readonly (readonly [RegExp, UsageGesture])[] = [
  [/^POST \/api\/imports\/[^/]+\/commit$/, 'statement_added'],
  [/^POST \/api\/bank-connections\/finish$/, 'bank_linked'],
  [/^POST \/api\/accounts$/, 'account_added'],
  [/^POST \/api\/transactions\/manual$/, 'expense_noted'],
  [/^POST \/api\/transactions\/[^/]+\/edit$/, 'operation_changed'],
  [/^POST \/api\/transactions\/bulk-update$/, 'operation_changed'],
  [/^PATCH \/api\/transactions\/[^/]+$/, 'operation_changed'],
  [/^PUT \/api\/budgets\/[^/]+$/, 'budget_set'],
  [/^POST \/api\/recurring$/, 'subscription_followed'],
  [/^POST \/api\/recurring\/(confirm|follow)$/, 'subscription_followed'],
  [/^PUT \/api\/transactions\/[^/]+\/shares$/, 'expense_shared'],
  [/^POST \/api\/receivables$/, 'expense_shared'],
  [/^POST \/api\/envelopes$/, 'envelope_made'],
  [/^POST \/api\/documents$/, 'document_filed'],
  [/^POST \/api\/month-close\/[^/]+\/close$/, 'month_closed'],
]

/** Where a statement is read: a refusal there is the file's. */
const STATEMENT_CALL = /^POST \/api\/imports\/(preview|identify)$/

/**
 * Never counted: the counters themselves, the sign-in (the server counts its
 * failures) and the calls a page makes on its own, again and again.
 */
const SILENT_CALL =
  /^(POST|PUT) \/api\/usage|^[A-Z]+ \/api\/(auth|health|notifications|profile)\b/

const SERVER_ERROR = 500
const TOO_MANY = 429
const TOO_LARGE = 413
/** Not a blockage: signed out, a password asked again, data still locked. */
const EXPECTED_REFUSALS = [401, 403, 404, 409, 423, 426]

/** The API answers a list of messages (`AllExceptionsFilter`), or one. */
function textOf(message: unknown): string {
  return [message].flat().join('; ')
}

/** Why a file was refused, from the API's own English message. */
function causeOfRefusedFile(status: number, message: string): UsageCause {
  if (status === TOO_LARGE || /^The (file|PDF) has more than/.test(message))
    return 'file_too_big'
  if (message.startsWith('Unrecognised CSV format')) return 'format_unknown'
  if (message.startsWith('Unrecognised PDF format')) return 'pdf_unknown'
  if (message.includes('holds no text')) return 'pdf_scanned'
  if (message.includes('password')) return 'file_locked'
  return 'file_unreadable'
}

function causeOfFailure(status: number): UsageCause {
  if (status === 0) return 'no_answer'
  if (status === TOO_MANY) return 'too_many_tries'
  return status >= SERVER_ERROR ? 'server_error' : 'refused'
}

/** One answer of the API: `status` 0 when none came. */
export interface UsageAnswer {
  method: string
  /** The address's path, its ids included: only matched, never kept. */
  path: string
  status: number
  /** The API's own message or messages, for a refused file: never kept. */
  message?: unknown
  /** The page it was asked from. */
  screen: UsageScreen
}

/** What an answer says: a gesture done, a blockage, or nothing to count. */
export function usageOf(
  answer: UsageAnswer,
): { gesture: UsageGesture } | { blockage: UsageBlockage } | null {
  const { method, status, screen } = answer
  const call = `${method} ${answer.path}`
  if (SILENT_CALL.test(call)) return null
  if (status >= 200 && status < 300) {
    const done = GESTURE_OF_CALL.find(([pattern]) => pattern.test(call))
    return done ? { gesture: done[1] } : null
  }
  if (status >= 300 && status < 400) return null
  // A read that fails is tried again: what counts is the error screen, when
  // the page ends up showing one (`causeOfErrorScreen`).
  if (method === 'GET' || EXPECTED_REFUSALS.includes(status)) return null
  const cause = causeOfFailure(status)
  if (STATEMENT_CALL.test(call) && status >= 400 && status < SERVER_ERROR) {
    if (status === TOO_MANY)
      return { blockage: { block: 'action_failed', screen, cause } }
    return {
      blockage: {
        block: 'statement_refused',
        screen,
        cause: causeOfRefusedFile(status, textOf(answer.message)),
      },
    }
  }
  return { blockage: { block: 'action_failed', screen, cause } }
}

/**
 * Why a page shows its error screen, from the kind of screen the web and the
 * phone app both draw; null for a page that is not there or not theirs.
 */
export function causeOfErrorScreen(kind: string): UsageCause | null {
  if (kind === 'offline' || kind === 'server') return 'no_answer'
  if (kind === 'limited') return 'too_many_tries'
  return kind === 'unexpected' ? 'server_error' : null
}
