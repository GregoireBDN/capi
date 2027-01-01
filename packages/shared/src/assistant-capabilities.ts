import { MODULE_GROUPS, MODULES } from './modules'
import type { ModuleId } from './modules'

/** One row of « Ce que l’assistant peut faire ». */
export interface Capability {
  key: string
  /** Its name on a tile, a word or two. */
  short: string
  /** What Claude does there, in a few words. */
  does: string
  /** How, in one short line. */
  detail: string
  /** Something to ask it, word for word. */
  ask: string
  /** The module it belongs to; none for the core, always there. */
  module?: ModuleId
}

/** A titled panel of rows: the core, then one per section of Réglages › Modules. */
export interface CapabilityPanel {
  label: string
  items: readonly Capability[]
}

/** What every assistant reaches whatever the switches: the core's tools. */
const CORE: readonly Capability[] = [
  {
    key: 'accounts',
    short: 'Comptes',
    does: 'Lire vos comptes',
    detail: 'Soldes, patrimoine et leur historique',
    ask: '« Combien j’ai sur mes comptes ? »',
  },
  {
    key: 'transactions',
    short: 'Opérations',
    does: 'Chercher et classer',
    detail: 'Retrouver, classer, créer une règle',
    ask: '« Classe mes opérations du mois »',
  },
  {
    key: 'budget',
    short: 'Budget',
    does: 'Suivre le budget',
    detail: 'Dépenses par catégorie et cibles du mois',
    ask: '« Où en est mon budget ? »',
  },
  {
    key: 'import',
    short: 'Relevés',
    does: 'Importer un relevé',
    detail: 'Un CSV ou un PDF, après votre aperçu',
    ask: '« Importe ce relevé »',
  },
]

/** Each module that brings MCP tools: what Claude does there, and how. */
const MODULE_ROWS: Partial<
  Record<ModuleId, Omit<Capability, 'key' | 'module'>>
> = {
  subscriptions: {
    short: 'Abonnements',
    does: 'Revoir les abonnements',
    detail: 'Ce qui revient, les hausses, une résiliation',
    ask: '« Quels abonnements ont augmenté ? »',
  },
  forecast: {
    short: 'Prévision',
    does: 'Prévoir la fin du mois',
    detail: 'Le solde attendu au dernier jour',
    ask: '« Combien il me restera fin du mois ? »',
  },
  'shared-expenses': {
    short: 'Partage',
    does: 'Partager une dépense',
    detail: 'Qui vous doit quoi, les remboursements',
    ask: '« Qui me doit de l’argent ? »',
  },
  envelopes: {
    short: 'Enveloppes',
    does: 'Remplir une enveloppe',
    detail: 'Mettre de côté pour un projet',
    ask: '« Mets 50 € dans l’enveloppe Vacances »',
  },
  investments: {
    short: 'Placements',
    does: 'Mettre à jour les placements',
    detail: 'Ce que vous avez placé, à sa valeur du jour',
    ask: '« Mets à jour mes placements »',
  },
  crypto: {
    short: 'Crypto',
    does: 'Suivre la crypto',
    detail: 'Les avoirs de vos portefeuilles',
    ask: '« Synchronise ma crypto »',
  },
  documents: {
    short: 'Documents',
    does: 'Ranger un document',
    detail: 'Un PDF scellé dans votre coffre',
    ask: '« Range ce PDF dans mes documents »',
  },
  salary: {
    short: 'Salaire',
    does: 'Saisir une fiche de paie',
    detail: 'Brut, cotisations et net payé',
    ask: '« Saisis ma fiche de paie »',
  },
  'month-close': {
    short: 'Bilan du mois',
    does: 'Faire le bilan du mois',
    detail: 'Revoir le mois, puis le clôturer',
    ask: '« Fais le bilan du mois »',
  },
  'year-review': {
    short: 'Bilan de l’année',
    does: 'Faire le bilan de l’année',
    detail: 'L’année en un coup d’œil',
    ask: '« Comment s’est passée mon année ? »',
  },
}

/** A section's modules with tools, each followed by its children's. */
function rowsOf(modules: readonly ModuleId[]): Capability[] {
  return modules.flatMap((id) => {
    const children = (Object.keys(MODULES) as ModuleId[]).filter(
      (child) => MODULES[child].dependsOn[0] === id,
    )
    return [id, ...children].flatMap((one): Capability[] => {
      const row = MODULE_ROWS[one]
      return row && MODULES[one].mcpTools.length > 0
        ? [{ key: one, module: one, ...row }]
        : []
    })
  })
}

/**
 * The panels (#1054, the owner: « mieux ranger », panels with more words):
 * « L’essentiel » first, then the sections of Réglages › Modules, each
 * module with MCP tools (`mcpTools`) one row; a section without any leaves.
 */
export const CAPABILITY_PANELS: readonly CapabilityPanel[] = [
  { label: 'L’essentiel', items: CORE },
  ...MODULE_GROUPS.map((group) => ({
    label: group.label,
    items: rowsOf(group.modules),
  })).filter((panel) => panel.items.length > 0),
]

/** Every part, but those of a module closed to the account. */
export const openCapabilities = (
  isClosed: (module: ModuleId) => boolean,
): Capability[] =>
  CAPABILITY_PANELS.flatMap((panel) => panel.items).filter(
    ({ module }) => module === undefined || !isClosed(module),
  )

/** How many parts of Capi an assistant reaches with the modules on. */
export function reachedCapabilities(
  isOn: (module: NonNullable<Capability['module']>) => boolean,
): number {
  return CAPABILITY_PANELS.flatMap((panel) => panel.items).filter(
    (part) => part.module === undefined || isOn(part.module),
  ).length
}
