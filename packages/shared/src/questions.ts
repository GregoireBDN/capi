import { categoryInUse } from './categories'
import type { CategoryUsage } from './categories'

/**
 * What the question is about: its icon is the platform's
 * (`QUESTION_ICONS`), its colour is here.
 */
export type QuestionSubject = keyof typeof QUESTION_TONES

/** The chart colour of each subject, or the app's blue. */
export const QUESTION_TONES = {
  access: 1,
  authenticator: 7,
  bank: 1,
  budget: 1,
  capture: 1,
  car: 2,
  category: 1,
  charge: 7,
  crypto: 2,
  device: 1,
  dividend: 6,
  document: 7,
  envelope: 5,
  format: 6,
  import: 7,
  key: 7,
  line: 7,
  message: 1,
  module: 1,
  month: 'primary',
  operation: 1,
  passkey: 'primary',
  payslip: 6,
  person: 'primary',
  rule: 7,
  shared: 1,
  signOut: 'primary',
  statement: 7,
  typing: 'primary',
  value: 6,
} as const satisfies Record<string, number | 'primary'>

/**
 * A question before something goes (#1875, the owner's « Au centre »): the
 * thing's icon, a title, two keys. Every one of the web app and of the phone
 * app is here, so they say the same words.
 */
export interface Question {
  title: string
  /**
   * One short line, only when it changes the decision: what stays, what
   * cannot be had back. Never « c'est définitif », never what the title says.
   */
  about?: string
  /** The word on the key that does it. */
  action: string
  /** The word on the key that leaves things as they are. */
  cancel?: string
  /** `delete`: a bin on the icon; `stop`: a cross; `do`: nothing is lost. */
  act: 'delete' | 'stop' | 'do'
  subject: QuestionSubject
}

const asks = (title: string) => `${title}\u00a0?`

const remove = (
  subject: QuestionSubject,
  what: string,
  about?: string,
): Question => ({
  title: asks(`Supprimer ${what}`),
  about,
  action: 'Supprimer',
  act: 'delete',
  subject,
})

const takeOff = (
  subject: QuestionSubject,
  what: string,
  about?: string,
): Question => ({
  title: asks(`Retirer ${what}`),
  about,
  action: 'Retirer',
  act: 'delete',
  subject,
})

const stop = (
  subject: QuestionSubject,
  [action, what]: [action: string, what: string],
  about?: string,
): Question => ({
  title: asks(`${action} ${what}`),
  about,
  action,
  act: 'stop',
  subject,
})

const giveUp = (what: string): Question => ({
  title: asks(`Abandonner ${what}`),
  action: 'Abandonner',
  cancel: 'Continuer',
  act: 'stop',
  subject: 'typing',
})

export const QUESTIONS = {
  // Operations and categories
  operation: () => remove('operation', 'cette opération'),
  capture: () => remove('capture', 'ce paiement'),
  category: (name: string) => remove('category', name),
  rule: () => remove('rule', 'la règle', 'Ses opérations seront reclassées'),
  applyRules: (): Question => ({
    title: asks('Réappliquer toutes les règles'),
    about: 'Ce qui est classé à la main ne change pas',
    action: 'Réappliquer',
    act: 'do',
    subject: 'rule',
  }),
  budget: (name: string) =>
    remove('budget', `le budget ${name}`, 'Les mois passés le gardent'),
  plannedIncome: (name: string) =>
    remove('budget', `le revenu prévu ${name}`, 'Les mois passés le gardent'),
  payslip: () => remove('payslip', 'cette fiche', 'Le virement reste'),
  envelope: (name: string) =>
    remove('envelope', name, 'Son argent redevient libre'),

  // People
  contact: (name: string) => remove('person', name),
  unlinkContact: (name: string) =>
    stop('person', ['Délier', name], 'Chacun garde son historique'),
  /** A charge a contact pays every month: `started`, some is noted already. */
  stopCharge: (name: string, started: boolean) =>
    stop(
      'charge',
      ['Arrêter', name],
      started ? 'Ce qui est déjà noté reste' : undefined,
    ),
  sharedLine: (name: string, month: string) =>
    stop('shared', ['Arrêter', name], `Pour vous deux, dès ${month}`),
  leaveSharedBudget: (partner: string) =>
    stop(
      'shared',
      ['Quitter', 'le budget commun'],
      `L’historique reste à ${partner}`,
    ),
  stopCarShare: () =>
    stop('car', ['Arrêter', 'le partage'], 'Les mois déjà partagés restent'),

  // Accounts and investments
  /** `what`: « la valeur », « le solde ». */
  value: (what: string, day: string) => remove('value', `${what} du ${day}`),
  statement: (day: string) =>
    remove('statement', `le relevé du ${day}`, 'Les valeurs saisies restent'),
  dividend: () => remove('dividend', 'ce dividende'),
  line: (name: string) =>
    takeOff('line', name, 'Les relevés passés la gardent'),
  holding: (name: string) =>
    remove('crypto', name, 'Les valeurs passées restent'),
  /** Typed by hand in a wallet read on the chain since. */
  typedHolding: (name: string) =>
    remove('crypto', name, 'Impossible à ressaisir ensuite'),
  walletKey: () =>
    takeOff('key', 'cette clé', 'Ses avoirs ne se mettront plus à jour'),

  // Statements and documents
  bank: (name: string): Question => ({
    title: asks(`Ne plus relier ${name}`),
    about: 'Les opérations restent dans Capi',
    action: 'Délier',
    act: 'stop',
    subject: 'bank',
  }),
  /** What the file added goes, with what was changed by hand since (#371). */
  undoImport: ({ added, edited }: { added: number; edited: number }) =>
    ({
      title: asks('Annuler cet import'),
      about: undone(added, edited),
      action: 'Retirer',
      cancel: 'Garder',
      act: 'delete',
      subject: 'import',
    }) satisfies Question,
  dropDocuments: (count: number): Question => ({
    title: asks('Annuler l’import'),
    about: count > 1 ? `Les ${count} documents seront retirés` : undefined,
    action: 'Retirer',
    cancel: 'Garder',
    act: 'delete',
    subject: 'document',
  }),
  format: () => remove('format', 'ce format', 'Les imports déjà faits restent'),
  document: () => remove('document', 'ce document'),
  closeMonth: (left: number): Question => ({
    title: asks('Clôturer quand même'),
    about: `Il reste ${left} chose${left > 1 ? 's' : ''} à régler`,
    action: 'Clôturer',
    act: 'do',
    subject: 'month',
  }),

  /** Its parts go off with it: their icons are shown. */
  moduleOff: (name: string): Question => ({
    title: asks(`Éteindre ${name}`),
    about: 'Rien n’est effacé',
    action: 'Éteindre',
    act: 'do',
    subject: 'module',
  }),

  // Sign-in and devices
  signOut: (): Question => ({
    title: asks('Se déconnecter'),
    action: 'Quitter',
    act: 'do',
    subject: 'signOut',
  }),
  session: (device: string) =>
    stop('device', ['Déconnecter', device], 'Au plus tard dans 15 minutes'),
  notifiedDevice: (device: string) =>
    takeOff('device', device, 'Il ne recevra plus de notifications'),
  passkey: (device: string) =>
    takeOff('passkey', device, 'À effacer aussi dans l’app Mots de passe'),
  authenticator: () =>
    takeOff(
      'authenticator',
      'l’authentificateur',
      'Les codes viendront par email',
    ),
  assistant: (name: string) => stop('access', ['Déconnecter', name]),
  access: (name: string) =>
    stop('access', ['Révoquer', name], 'Il faudra créer un nouvel accès'),

  // What was typed
  leaveTyping: () => giveUp('la saisie'),
  leaveChanges: () => giveUp('les modifications'),

  // The admin site
  user: (name: string) =>
    remove('person', name, 'Avec son compte et toutes ses données'),
  stopCounting: (name: string): Question => ({
    title: asks(`Ne plus compter ${name}`),
    about: 'Son temps et ses blocages seront effacés',
    action: 'Arrêter',
    act: 'stop',
    subject: 'person',
  }),
  message: () => remove('message', 'ce message', 'Plus personne ne le verra'),
  feedback: () => remove('message', 'ce retour'),
}

function undone(added: number, edited: number): string {
  const many = added > 1 ? 's' : ''
  const gone = `${added} opération${many} retirée${many}`
  return edited === 0
    ? gone
    : `${gone}, dont ${edited} modifiée${edited > 1 ? 's' : ''} à la main`
}

/** What moves with a category. Operations first: they are what the user knows. */
function categoryMove(usage: CategoryUsage): { count: number; title: string } {
  if (usage.transactions > 0)
    return {
      count: usage.transactions,
      title: asks(
        usage.transactions > 1
          ? 'Où vont ses opérations'
          : 'Où va son opération',
      ),
    }
  if (usage.recurringItems > 0)
    return {
      count: usage.recurringItems,
      title: asks(
        usage.recurringItems > 1
          ? 'Où vont ses abonnements'
          : 'Où va son abonnement',
      ),
    }
  if (usage.rules > 0)
    return {
      count: usage.rules,
      title: asks(usage.rules > 1 ? 'Où vont ses règles' : 'Où va sa règle'),
    }
  return { count: usage.budgets, title: asks('Où va son budget') }
}

/**
 * Before a category goes: alone, or, in use, where its content goes, with how
 * much moves for the arrow (null: nothing moves). Without another category
 * of its kind (`hasTargets`), `blocked`: the window says what to do first.
 */
export function categoryQuestion(
  name: string,
  usage: CategoryUsage | undefined,
  hasTargets: boolean,
): { question: Question; count: number | null; blocked: boolean } {
  const alone = QUESTIONS.category(name)
  if (!usage || !categoryInUse(usage))
    return { question: alone, count: null, blocked: false }
  if (!hasTargets) {
    const about = 'Il faut d’abord une autre catégorie'
    return { question: { ...alone, about }, count: null, blocked: true }
  }
  const { count, title } = categoryMove(usage)
  return { question: { ...alone, title }, count, blocked: false }
}
