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

/** The icon of each row of « Ce qu’il peut faire », by its key. */
export const CAPABILITY_ICONS: Record<string, LucideIcon> = {
  subscriptions: CalendarSyncIcon,
  forecast: TelescopeIcon,
  'shared-expenses': UsersRoundIcon,
  envelopes: MailIcon,
  investments: TrendingUpIcon,
  crypto: BitcoinIcon,
  documents: FolderLockIcon,
  salary: BanknoteIcon,
  'month-close': NotebookPenIcon,
  'year-review': CalendarCheckIcon,
  accounts: LandmarkIcon,
  transactions: ArrowRightLeftIcon,
  budget: ChartPieIcon,
  import: FileUpIcon,
}
