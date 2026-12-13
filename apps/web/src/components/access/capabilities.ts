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
import { MODULE_IDS, MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'

/** One tile of « Ce que Claude peut faire ». */
export interface Capability {
  key: string
  label: string
  /** What Claude does there, in a few words. */
  does: string
  icon: LucideIcon
  /** The module it belongs to; none for the core, always there. */
  module?: ModuleId
}

/** What every assistant reaches whatever the switches: the core's tools. */
const CORE: readonly Capability[] = [
  {
    key: 'accounts',
    label: 'Comptes',
    does: 'Lire vos comptes',
    icon: LandmarkIcon,
  },
  {
    key: 'transactions',
    label: 'Opérations',
    does: 'Chercher et classer',
    icon: ArrowRightLeftIcon,
  },
  {
    key: 'budget',
    label: 'Budget',
    does: 'Suivre le budget',
    icon: ChartPieIcon,
  },
  {
    key: 'import',
    label: 'Relevés',
    does: 'Importer un relevé',
    icon: FileUpIcon,
  },
]

/** The icon of each module that brings tools (the nav's when it has a page). */
const MODULE_ICONS: Partial<Record<ModuleId, LucideIcon>> = {
  subscriptions: CalendarSyncIcon,
  'shared-expenses': UsersRoundIcon,
  envelopes: MailIcon,
  investments: TrendingUpIcon,
  crypto: BitcoinIcon,
  documents: FolderLockIcon,
  salary: BanknoteIcon,
  forecast: TelescopeIcon,
  'month-close': NotebookPenIcon,
  'year-review': CalendarCheckIcon,
}

/** What Claude does in each module that brings tools. */
const DOES: Partial<Record<ModuleId, string>> = {
  subscriptions: 'Revoir les abonnements',
  'shared-expenses': 'Partager une dépense',
  envelopes: 'Remplir une enveloppe',
  investments: 'Mettre à jour les placements',
  crypto: 'Suivre la crypto',
  documents: 'Ranger un document',
  salary: 'Saisir une fiche de paie',
  forecast: 'Prévoir la fin du mois',
  'month-close': 'Faire le bilan du mois',
  'year-review': 'Faire le bilan de l’année',
}

/**
 * Every tile, the core first then one per module that brings MCP tools
 * (`mcpTools` of the registry), in the registry's order (#1054).
 */
export const CAPABILITIES: readonly Capability[] = [
  ...CORE,
  ...MODULE_IDS.filter((id) => MODULES[id].mcpTools.length > 0).map(
    (id): Capability => ({
      key: id,
      label: MODULES[id].label,
      does: DOES[id] ?? MODULES[id].label,
      icon: MODULE_ICONS[id] ?? ChartPieIcon,
      module: id,
    }),
  ),
]
