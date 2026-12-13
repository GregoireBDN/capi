import {
  ArrowRightLeftIcon,
  BanknoteIcon,
  BitcoinIcon,
  CalendarCheckIcon,
  CalendarSyncIcon,
  ChartPieIcon,
  FileUpIcon,
  FolderLockIcon,
  LandmarkIcon,
  MailIcon,
  NotebookPenIcon,
  TelescopeIcon,
  TrendingUpIcon,
  UsersRoundIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { MODULE_GROUPS, MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'

/** One row of « Ce que l’assistant peut faire ». */
export interface Capability {
  key: string
  /** What Claude does there, in a few words. */
  does: string
  /** How, in one short line. */
  detail: string
  /** Something to ask it, word for word. */
  ask: string
  icon: LucideIcon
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
    does: 'Lire vos comptes',
    detail: 'Soldes, patrimoine et leur historique',
    ask: '« Combien j’ai sur mes comptes ? »',
    icon: LandmarkIcon,
  },
  {
    key: 'transactions',
    does: 'Chercher et classer',
    detail: 'Retrouver, classer, créer une règle',
    ask: '« Classe mes opérations du mois »',
    icon: ArrowRightLeftIcon,
  },
  {
    key: 'budget',
    does: 'Suivre le budget',
    detail: 'Dépenses par catégorie et cibles du mois',
    ask: '« Où en est mon budget ? »',
    icon: ChartPieIcon,
  },
  {
    key: 'import',
    does: 'Importer un relevé',
    detail: 'Un CSV ou un PDF, après votre aperçu',
    ask: '« Importe ce relevé »',
    icon: FileUpIcon,
  },
]

/** Each module that brings MCP tools: what Claude does there, and how. */
const MODULE_ROWS: Partial<
  Record<ModuleId, Omit<Capability, 'key' | 'module'>>
> = {
  subscriptions: {
    does: 'Revoir les abonnements',
    detail: 'Ce qui revient, les hausses, une résiliation',
    ask: '« Quels abonnements ont augmenté ? »',
    icon: CalendarSyncIcon,
  },
  forecast: {
    does: 'Prévoir la fin du mois',
    detail: 'Le solde attendu au dernier jour',
    ask: '« Combien il me restera fin du mois ? »',
    icon: TelescopeIcon,
  },
  'shared-expenses': {
    does: 'Partager une dépense',
    detail: 'Qui vous doit quoi, les remboursements',
    ask: '« Qui me doit de l’argent ? »',
    icon: UsersRoundIcon,
  },
  envelopes: {
    does: 'Remplir une enveloppe',
    detail: 'Mettre de côté pour un projet',
    ask: '« Mets 50 € dans l’enveloppe Vacances »',
    icon: MailIcon,
  },
  investments: {
    does: 'Mettre à jour les placements',
    detail: 'PEA, assurance vie, compte-titres',
    ask: '« Mets à jour mon PEA »',
    icon: TrendingUpIcon,
  },
  crypto: {
    does: 'Suivre la crypto',
    detail: 'Les avoirs de vos portefeuilles',
    ask: '« Synchronise ma crypto »',
    icon: BitcoinIcon,
  },
  documents: {
    does: 'Ranger un document',
    detail: 'Un PDF scellé dans votre coffre',
    ask: '« Range ce PDF dans mes documents »',
    icon: FolderLockIcon,
  },
  salary: {
    does: 'Saisir une fiche de paie',
    detail: 'Brut, cotisations et net payé',
    ask: '« Saisis ma fiche de paie »',
    icon: BanknoteIcon,
  },
  'month-close': {
    does: 'Faire le bilan du mois',
    detail: 'Revoir le mois, puis le clôturer',
    ask: '« Fais le bilan du mois »',
    icon: NotebookPenIcon,
  },
  'year-review': {
    does: 'Faire le bilan de l’année',
    detail: 'L’année en un coup d’œil',
    ask: '« Comment s’est passée mon année ? »',
    icon: CalendarCheckIcon,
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
