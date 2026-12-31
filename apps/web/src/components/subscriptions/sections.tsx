import {
  ArrowDownToLineIcon,
  BanIcon,
  CirclePlayIcon,
  EyeOffIcon,
  HouseIcon,
  InboxIcon,
  RefreshCwIcon,
  SearchIcon,
  SparklesIcon,
  WavesIcon,
} from 'lucide-react'
import type { PageSection } from './SectionCards'
import { SECTION_COLORS } from './SectionChoice'

const ARCHIVE = 'var(--primary)'

/**
 * Every section of Abonnements, its icon and the colour of its marks: pink
 * for the subscriptions, blue for the charges and what folds (#1878), green
 * for the incomes of Salaire.
 */
export const SECTIONS = {
  todo: { title: 'À vérifier', color: 'var(--primary)', icon: <InboxIcon /> },
  renew: {
    title: 'À renouveler',
    color: 'var(--primary)',
    icon: <RefreshCwIcon />,
  },
  news: { title: 'Nouveaux', color: 'var(--primary)', icon: <SparklesIcon /> },
  unfollowed: {
    title: 'Pas suivis',
    color: SECTION_COLORS.subscription,
    icon: <SearchIcon />,
  },
  subscription: {
    title: 'Abonnements',
    color: SECTION_COLORS.subscription,
    icon: <CirclePlayIcon />,
  },
  fixed: {
    title: 'Charges fixes',
    color: SECTION_COLORS.fixed,
    icon: <HouseIcon />,
  },
  variable: {
    title: 'Charges variables',
    color: SECTION_COLORS.variable,
    icon: <WavesIcon />,
  },
  incomes: {
    title: 'Revenus',
    color: SECTION_COLORS.incomes,
    icon: <ArrowDownToLineIcon />,
  },
  ended: { title: 'Résiliés', color: ARCHIVE, icon: <BanIcon /> },
  dismissed: { title: 'Ignorés', color: ARCHIVE, icon: <EyeOffIcon /> },
} satisfies Record<string, PageSection>
