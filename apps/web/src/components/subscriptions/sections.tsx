import {
  ArrowDownToLineIcon,
  BanIcon,
  CirclePlayIcon,
  EyeOffIcon,
  HouseIcon,
  InboxIcon,
  RefreshCwIcon,
  SearchIcon,
  WavesIcon,
} from 'lucide-react'
import type { BandSection } from './BandCard'
import { SECTION_COLORS } from './SectionChoice'

const ARCHIVE = 'var(--muted-foreground)'

/**
 * Every section of Abonnements, its colour and its icon (« A · Une carte
 * par section », 2026-12-19): one colour per section, never per item.
 */
export const SECTIONS = {
  renew: {
    title: 'À renouveler',
    color: 'var(--chart-4)',
    icon: <RefreshCwIcon />,
  },
  news: { title: 'Nouveaux', color: 'var(--primary)', icon: <InboxIcon /> },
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
} satisfies Record<string, BandSection>
