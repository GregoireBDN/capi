import type { AskPhraseId } from '@capi/shared/ask-phrases'
import type { JournalSubject } from '@capi/shared/assistant-journal'
import {
  ArrowRightLeft,
  Banknote,
  Bitcoin,
  CalendarCheck,
  CalendarSync,
  ChartPie,
  ClipboardCheck,
  FileUp,
  FolderLock,
  HandCoins,
  Landmark,
  Mail,
  NotebookPen,
  PiggyBank,
  Plane,
  ReceiptText,
  Repeat,
  Target,
  Telescope,
  TrendingUp,
  Upload,
  Users,
  UsersRound,
  WandSparkles,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { Tone } from '#/lib/theme'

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

/** Each ready question's icon and colour, as in the web app. */
export const PHRASE_LOOKS: Partial<
  Record<AskPhraseId, { icon: LucideIcon; tone: Tone }>
> = {
  'month-review': { icon: ClipboardCheck, tone: 'chart1' },
  import: { icon: FileUp, tone: 'chart4' },
  spending: { icon: ChartPie, tone: 'chart2' },
  pea: { icon: TrendingUp, tone: 'chart7' },
  trip: { icon: Plane, tone: 'chart3' },
  owed: { icon: Users, tone: 'chart5' },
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
