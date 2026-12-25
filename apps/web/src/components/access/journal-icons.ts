import {
  BanknoteIcon,
  CalendarCheckIcon,
  FolderLockIcon,
  HandCoinsIcon,
  LandmarkIcon,
  MailIcon,
  PiggyBankIcon,
  ReceiptTextIcon,
  RepeatIcon,
  TargetIcon,
  UploadIcon,
  WandSparklesIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { JournalSubject } from '@capi/shared/assistant-journal'

/** The icon of each kind of row of the assistants' journal. */
export const JOURNAL_ICONS: Record<JournalSubject, LucideIcon> = {
  transactions: ReceiptTextIcon,
  rules: WandSparklesIcon,
  subscriptions: RepeatIcon,
  accounts: LandmarkIcon,
  envelopes: MailIcon,
  imports: UploadIcon,
  months: CalendarCheckIcon,
  budgets: TargetIcon,
  owed: HandCoinsIcon,
  payslips: BanknoteIcon,
  documents: FolderLockIcon,
  savings: PiggyBankIcon,
}
