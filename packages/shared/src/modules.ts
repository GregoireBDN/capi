/**
 * The modules a user switches on and off (ADR 0013, #980): one manifest per
 * module, read by everything else (the API's switches and `@RequiresModule`,
 * the web app's route guard and, from #981, its settings, navigation and
 * dashboard; the MCP's tool list from #982). Adding a module touches its
 * folder and its manifest only.
 *
 * A switch hides, it never recomputes: nothing here is read by a service
 * that computes a figure (ADR 0013 § 1).
 *
 * Plain TypeScript with no dependency: the API requires the compiled copy
 * (`dist/modules.js`, built on install), the web app imports this file.
 */

/** Every module, in the order Réglages › Modules lists them. */
export const MODULE_IDS = [
  'assistant',
  'subscriptions',
  'shared-expenses',
  'shared-budget',
  'fuel',
  'envelopes',
  'investments',
  'pea',
  'life-insurance',
  'securities',
  'crypto',
  'documents',
  'salary',
  'forecast',
  'month-close',
  'year-review',
] as const

export type ModuleId = (typeof MODULE_IDS)[number]

/** What one module is, and what of the app it brings. */
export interface ModuleManifest {
  readonly id: ModuleId
  /** Its name in Réglages › Modules. */
  readonly label: string
  /** What it is, in a few words, under its name (Réglages › Modules). */
  readonly explainer: string
  /**
   * The need it answers, on the welcome screen's « De quoi as-tu besoin ? »
   * (#985): a verb and its object, never the module's name alone; for a
   * module offered there (no parent), one line at 320px, about 22 characters.
   */
  readonly need: string
  /**
   * The modules it cannot work without: switching it on switches them on,
   * switching one of them off switches it off (ADR 0013 § 4).
   */
  readonly dependsOn: readonly ModuleId[]
  /** Its state for a user who never switched it (a new user). */
  readonly defaultOn: boolean
  /**
   * Its pages (web paths): their nav entries leave the menus and the pages
   * redirect to the settings while it is off. A path covers its sub-pages.
   */
  readonly pages: readonly string[]
  /** Its dashboard cards (`DashboardWidgetType`). */
  readonly dashboardCards: readonly string[]
  /** Its notification kinds (`NOTIFICATION_KINDS`). */
  readonly notificationKinds: readonly string[]
  /** Its tools in the MCP server. */
  readonly mcpTools: readonly string[]
  /**
   * Its kinds of account (`AccountType`, #983): not offered, not listed and
   * their pages closed while it is off; their values keep counting.
   */
  readonly accountTypes: readonly string[]
  /**
   * Its kinds of « À faire » (`TodoKind`, #984): not listed, not counted and
   * not reminded while it is off; what they point to stays.
   */
  readonly todoKinds: readonly string[]
}

/** A manifest, checked against `ModuleManifest`. */
export function defineModule<const TModule extends ModuleManifest>(
  manifest: TModule,
): TModule {
  return manifest
}

/**
 * Every AI assistant at once, Claude, ChatGPT and Gemini (the owner,
 * 2026-12-12, #1053): off, Capi shows no trace of AI and the MCP server
 * answers « module coupé » to every assistant; script tokens stay
 * (Réglages › Sécurité). Off for a new user. Its tools are all of them:
 * the MCP server hides every tool while it is off (`mcpOff`).
 */
const assistant = defineModule({
  id: 'assistant',
  label: 'Assistant IA',
  explainer: 'Claude, ChatGPT, Gemini',
  need: 'Demander à une IA',
  dependsOn: [],
  defaultOn: false,
  pages: ['/assistants', '/settings/access'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: [],
  accountTypes: [],
  todoKinds: [],
})

const subscriptions = defineModule({
  id: 'subscriptions',
  label: 'Abonnements',
  explainer: 'Ce qui revient chaque mois',
  need: 'Voir mes abonnements',
  dependsOn: [],
  defaultOn: true,
  pages: ['/subscriptions'],
  dashboardCards: ['upcoming_debits'],
  notificationKinds: [
    'debit_tomorrow',
    'expected_not_arrived',
    'price_changed',
    'subscription_detected',
    'prepaid_renewal',
  ],
  mcpTools: ['subscriptions', 'review_subscriptions', 'cancel_subscription'],
  accountTypes: [],
  todoKinds: ['renewal', 'subscriptions'],
})

const sharedExpenses = defineModule({
  id: 'shared-expenses',
  label: 'Dépenses partagées',
  explainer: 'Qui te doit quoi',
  need: 'Partager des dépenses',
  dependsOn: [],
  defaultOn: false,
  pages: ['/owed', '/settings/contacts'],
  dashboardCards: ['owed'],
  notificationKinds: [
    'repayments_to_link',
    'friend_repaid',
    'repayment_requested',
    'shared_expense_added',
  ],
  mcpTools: [
    'owed_to_me',
    'share_expense',
    'paid_for_me',
    'link_repayment',
    'forgive_debt',
  ],
  accountTypes: [],
  todoKinds: ['repayment'],
})

const sharedBudget = defineModule({
  id: 'shared-budget',
  label: 'Budget partagé',
  explainer: 'Un budget à deux',
  need: 'Un budget à deux',
  dependsOn: ['shared-expenses'],
  defaultOn: false,
  pages: ['/shared-budgets'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: [],
  accountTypes: [],
  todoKinds: [],
})

/**
 * Fuel shared with someone (#963, epic #962): the fills of one or two cars
 * split at each month end into « Dépenses partagées ». Discreet: no card,
 * no notification, no tool (the owner, 2026-12-11).
 */
const fuel = defineModule({
  id: 'fuel',
  label: 'Essence',
  explainer: 'La voiture à deux',
  need: 'Partager l’essence',
  dependsOn: ['shared-expenses'],
  defaultOn: false,
  pages: ['/settings/cars'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: ['fuel_month', 'note_fuel_trip'],
  accountTypes: [],
  todoKinds: [],
})

const envelopes = defineModule({
  id: 'envelopes',
  label: 'Enveloppes',
  explainer: 'De côté pour un projet',
  need: 'Mettre de côté',
  dependsOn: [],
  defaultOn: false,
  pages: ['/envelopes'],
  dashboardCards: ['envelopes'],
  notificationKinds: ['envelope_filled', 'envelope_due'],
  mcpTools: ['create_envelope', 'add_to_envelope'],
  accountTypes: [],
  todoKinds: [],
})

const investments = defineModule({
  id: 'investments',
  label: 'Placements',
  explainer: 'Ce que tu as placé',
  need: 'Suivre mes placements',
  dependsOn: [],
  defaultOn: false,
  pages: [],
  dashboardCards: ['investments'],
  notificationKinds: ['investment_values'],
  mcpTools: [
    'list_investment_accounts',
    'create_investment_account',
    'add_investment_snapshots',
    'set_invested_amount',
    'sync_security_positions',
  ],
  accountTypes: ['employee_savings'],
  todoKinds: ['values'],
})

/**
 * The kinds of investment account under Placements (the owner, 2026-12-11,
 * #981): each its own switch, on only with Placements. Off, its kind of
 * account is not offered, its accounts leave the lists and their pages
 * close (#983); their values keep counting.
 */
const pea = defineModule({
  id: 'pea',
  label: 'PEA',
  explainer: 'Tes actions en PEA',
  need: 'Suivre mon PEA',
  dependsOn: ['investments'],
  defaultOn: false,
  pages: [],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: [],
  accountTypes: ['brokerage'],
  todoKinds: [],
})

const lifeInsurance = defineModule({
  id: 'life-insurance',
  label: 'Assurance vie',
  explainer: 'Tes contrats',
  need: 'Suivre mon assurance vie',
  dependsOn: ['investments'],
  defaultOn: false,
  pages: [],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: [],
  accountTypes: ['life_insurance'],
  todoKinds: [],
})

const securities = defineModule({
  id: 'securities',
  label: 'Compte-titres',
  explainer: 'Tes titres hors PEA',
  need: 'Suivre mes titres',
  dependsOn: ['investments'],
  defaultOn: false,
  pages: [],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: [],
  accountTypes: ['securities'],
  todoKinds: [],
})

const crypto = defineModule({
  id: 'crypto',
  label: 'Crypto',
  explainer: 'Au cours du jour',
  need: 'Suivre ma crypto',
  dependsOn: ['investments'],
  defaultOn: false,
  pages: ['/crypto'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: ['sync_crypto_holdings'],
  accountTypes: ['crypto'],
  todoKinds: [],
})

const documents = defineModule({
  id: 'documents',
  label: 'Documents',
  explainer: 'Tes papiers à l’abri',
  need: 'Ranger mes papiers',
  dependsOn: [],
  defaultOn: false,
  pages: ['/documents'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: ['file_document'],
  accountTypes: [],
  todoKinds: [],
})

const salary = defineModule({
  id: 'salary',
  label: 'Salaire',
  explainer: 'Ta fiche de paie expliquée',
  need: 'Comprendre ma paie',
  dependsOn: [],
  defaultOn: false,
  pages: ['/salary'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: ['add_payslip'],
  accountTypes: [],
  todoKinds: [],
})

const forecast = defineModule({
  id: 'forecast',
  label: 'Prévision',
  explainer: 'Ta fin de mois',
  need: 'Prévoir ma fin de mois',
  dependsOn: [],
  defaultOn: true,
  // No page (#1551): the assistant, the notification and the MCP tool only.
  pages: [],
  dashboardCards: ['forecast'],
  notificationKinds: ['month_end_below_threshold'],
  mcpTools: ['month_end_forecast'],
  accountTypes: [],
  todoKinds: [],
})

const monthClose = defineModule({
  id: 'month-close',
  label: 'Clôture du mois',
  explainer: 'Le point chaque mois',
  need: 'Clore chaque mois',
  dependsOn: [],
  defaultOn: false,
  pages: ['/month-review'],
  dashboardCards: [],
  notificationKinds: ['close_month'],
  mcpTools: ['month_close_status', 'close_months', 'update_month_review'],
  accountTypes: [],
  todoKinds: ['close'],
})

const yearReview = defineModule({
  id: 'year-review',
  label: 'Bilan de l’année',
  explainer: 'Ton année d’un coup d’œil',
  need: 'Revoir mon année',
  dependsOn: [],
  defaultOn: true,
  pages: ['/year-review'],
  dashboardCards: [],
  notificationKinds: [],
  mcpTools: ['year_review'],
  accountTypes: [],
  todoKinds: [],
})

/** Every module's manifest, by id. */
export const MODULES: { readonly [Id in ModuleId]: ModuleManifest } = {
  assistant,
  subscriptions,
  'shared-expenses': sharedExpenses,
  'shared-budget': sharedBudget,
  fuel,
  envelopes,
  investments,
  pea,
  'life-insurance': lifeInsurance,
  securities,
  crypto,
  documents,
  salary,
  forecast,
  'month-close': monthClose,
  'year-review': yearReview,
}

/**
 * The sections of Réglages › Modules (the owner, 2026-12-12, #981; four
 * since #1646): every module without a parent in one of them, children on
 * their parent's own page.
 */
export const MODULE_GROUPS: readonly {
  readonly label: string
  readonly modules: readonly ModuleId[]
}[] = [
  {
    label: 'Au quotidien',
    modules: ['assistant', 'subscriptions', 'forecast'],
  },
  { label: 'À plusieurs', modules: ['shared-expenses'] },
  { label: 'Épargne', modules: ['envelopes', 'investments'] },
  {
    label: 'Papiers et bilans',
    modules: ['documents', 'salary', 'month-close', 'year-review'],
  },
]

/** What the welcome screen offers: every module without a parent. */
export const OFFERED_MODULES: readonly ModuleId[] = MODULE_GROUPS.flatMap(
  (group) => group.modules,
)

/**
 * What choosing `offered` switches on: each with the modules under it
 * (Placements brings PEA, Assurance vie…), fine-tuned later in Réglages.
 */
export function modulesOf(offered: ReadonlySet<ModuleId>): ModuleId[] {
  return MODULE_IDS.filter((id) => offered.has(MODULES[id].dependsOn[0] ?? id))
}

/** Whether `id` names a module. */
export function isModuleId(id: string): id is ModuleId {
  return (MODULE_IDS as readonly string[]).includes(id)
}

/** On or off, for every module. */
export type ModuleStates = { readonly [Id in ModuleId]: boolean }

/**
 * Every module's state from what the user saved: a module never switched
 * is at its default (ADR 0013 § 3).
 */
export function moduleStates(
  saved: Partial<Record<string, boolean>>,
): ModuleStates {
  const states = {} as Record<ModuleId, boolean>
  for (const id of MODULE_IDS) states[id] = saved[id] ?? MODULES[id].defaultOn
  return states
}

/** What `id` depends on, directly or through another module. */
export function dependenciesOf(id: ModuleId): ModuleId[] {
  const found = new Set<ModuleId>()
  const visit = (current: ModuleId) => {
    for (const parent of MODULES[current].dependsOn) {
      if (found.has(parent)) continue
      found.add(parent)
      visit(parent)
    }
  }
  visit(id)
  return [...found]
}

/** What depends on `id`, directly or through another module. */
export function dependentsOf(id: ModuleId): ModuleId[] {
  return MODULE_IDS.filter((other) => dependenciesOf(other).includes(id))
}

/**
 * The states after switching `id` on or off: on switches on what it
 * depends on, off switches off what depends on it (ADR 0013 § 4), so a
 * module is never on with a dependency off.
 */
export function switchModule(
  states: ModuleStates,
  id: ModuleId,
  on: boolean,
): ModuleStates {
  const next: Record<ModuleId, boolean> = { ...states, [id]: on }
  const carried = on ? dependenciesOf(id) : dependentsOf(id)
  for (const other of carried) next[other] = on
  return next
}

/**
 * The states of a user who chose `chosen` (the welcome screen, #985): those
 * and what they depend on on, every other module off.
 */
export function chooseModules(chosen: readonly ModuleId[]): ModuleStates {
  let states = moduleStates(
    Object.fromEntries(MODULE_IDS.map((id) => [id, false])),
  )
  for (const id of chosen) states = switchModule(states, id, true)
  return states
}

/** The module whose page `path` is, if any. */
export function moduleOfPath(path: string): ModuleId | undefined {
  return MODULE_IDS.find((id) =>
    MODULES[id].pages.some(
      (page) => path === page || path.startsWith(`${page}/`),
    ),
  )
}

/** The module a dashboard card (`DashboardWidgetType`) belongs to, if any. */
export function moduleOfDashboardCard(type: string): ModuleId | undefined {
  return MODULE_IDS.find((id) => MODULES[id].dashboardCards.includes(type))
}

/** The module a notification kind belongs to, if any. */
export function moduleOfNotificationKind(kind: string): ModuleId | undefined {
  return MODULE_IDS.find((id) => MODULES[id].notificationKinds.includes(kind))
}

/** The module a kind of account (`AccountType`) belongs to, if any (#983). */
export function moduleOfAccountType(type: string): ModuleId | undefined {
  return MODULE_IDS.find((id) => MODULES[id].accountTypes.includes(type))
}

/** The module a kind of « À faire » (`TodoKind`) belongs to, if any (#984). */
export function moduleOfTodoKind(kind: string): ModuleId | undefined {
  return MODULE_IDS.find((id) => MODULES[id].todoKinds.includes(kind))
}

/** The module an MCP tool belongs to, if any. */
export function moduleOfMcpTool(tool: string): ModuleId | undefined {
  return MODULE_IDS.find((id) => MODULES[id].mcpTools.includes(tool))
}
