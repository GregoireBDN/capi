import type { JournalSubject } from '@capi/shared/assistant-journal'
import {
  ArrowRightLeft,
  Banknote,
  Bitcoin,
  CalendarCheck,
  CalendarSync,
  ChartPie,
  FileUp,
  FolderLock,
  HandCoins,
  Landmark,
  Mail,
  NotebookPen,
  PiggyBank,
  ReceiptText,
  Repeat,
  Target,
  Telescope,
  TrendingUp,
  Upload,
  UsersRound,
  WandSparkles,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'

/** The icon of each row of « Ce qu’il peut faire », by its key. */
export const CAPABILITY_ICONS: Record<string, LucideIcon> = {
  accounts: Landmark,
  transactions: ArrowRightLeft,
  budget: ChartPie,
  import: FileUp,
  subscriptions: CalendarSync,
  forecast: Telescope,
  'shared-expenses': UsersRound,
  envelopes: Mail,
  investments: TrendingUp,
  crypto: Bitcoin,
  documents: FolderLock,
  salary: Banknote,
  'month-close': NotebookPen,
  'year-review': CalendarCheck,
}

/** The icon of each kind of row of the assistants' journal. */
export const JOURNAL_ICONS: Record<JournalSubject, LucideIcon> = {
  transactions: ReceiptText,
  rules: WandSparkles,
  subscriptions: Repeat,
  accounts: Landmark,
  envelopes: Mail,
  imports: Upload,
  months: CalendarCheck,
  budgets: Target,
  owed: HandCoins,
  payslips: Banknote,
  documents: FolderLock,
  savings: PiggyBank,
}
