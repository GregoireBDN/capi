import { USAGE_GESTURES, USAGE_SCREENS } from '@capi/shared/usage'
import type { UsageGesture, UsageScreen } from '@capi/shared/usage'
import {
  ArrowLeftRightIcon,
  BotIcon,
  CalendarCheckIcon,
  ChartPieIcon,
  DoorOpenIcon,
  FilePlusIcon,
  FileTextIcon,
  FolderLockIcon,
  GemIcon,
  HandCoinsIcon,
  HouseIcon,
  KeyRoundIcon,
  LandmarkIcon,
  ListChecksIcon,
  MailOpenIcon,
  PencilLineIcon,
  PiggyBankIcon,
  RepeatIcon,
  ScrollTextIcon,
  SettingsIcon,
  SplitIcon,
  TagIcon,
  TelescopeIcon,
  UploadIcon,
  WalletCardsIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type Look = { name: string; icon: LucideIcon }

const SCREEN_ICONS: Record<UsageScreen, LucideIcon> = {
  home: HouseIcon,
  operations: ArrowLeftRightIcon,
  statements: FileTextIcon,
  budget: ChartPieIcon,
  subscriptions: RepeatIcon,
  wealth: GemIcon,
  envelopes: MailOpenIcon,
  owed: HandCoinsIcon,
  reviews: ScrollTextIcon,
  forecast: TelescopeIcon,
  flow: SplitIcon,
  salary: WalletIcon,
  documents: FolderLockIcon,
  todo: ListChecksIcon,
  assistants: BotIcon,
  settings: SettingsIcon,
  welcome: DoorOpenIcon,
  sign_in: KeyRoundIcon,
}
const GESTURE_ICONS: Record<UsageGesture, LucideIcon> = {
  statement_added: UploadIcon,
  bank_linked: LandmarkIcon,
  account_added: WalletCardsIcon,
  operation_changed: TagIcon,
  expense_noted: PencilLineIcon,
  budget_set: ChartPieIcon,
  subscription_followed: RepeatIcon,
  expense_shared: HandCoinsIcon,
  envelope_made: PiggyBankIcon,
  document_filed: FilePlusIcon,
  month_closed: CalendarCheckIcon,
}

function looks<TName extends string>(
  names: Record<TName, string>,
  icons: Record<TName, LucideIcon>,
) {
  const entries = Object.entries(names) as [TName, string][]
  return Object.fromEntries(
    entries.map(([id, name]) => [id, { name, icon: icons[id] }]),
  ) as Record<TName, Look>
}

/** The pages and gestures as the admin reads them: a name, an icon. */
export const SCREEN_LOOK = looks(USAGE_SCREENS, SCREEN_ICONS)
export const GESTURE_LOOK = looks(USAGE_GESTURES, GESTURE_ICONS)
