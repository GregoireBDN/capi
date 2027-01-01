import {
  ArrowLeftRight,
  Baby,
  BaggageClaim,
  Banknote,
  Beer,
  Bike,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Car,
  CircleHelp,
  Coffee,
  Coins,
  Droplet,
  Dumbbell,
  Film,
  Flame,
  Flower2,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Hammer,
  HandCoins,
  HandHeart,
  HeartHandshake,
  HeartPulse,
  House,
  KeyRound,
  Landmark,
  Music,
  PartyPopper,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Repeat,
  Scissors,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Stethoscope,
  Tag,
  Ticket,
  TrainFront,
  TrendingUp,
  Tv,
  Undo2,
  Users,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { flagOf } from '@capi/shared/flags'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_GLYPHS } from '@capi/shared/account-glyphs'
import { ACCOUNT_TONES } from '@capi/shared/tones'
import { accountGlyph } from './account-glyph'
import { flagComponent } from './flag'
import type { Theme, Tone } from './theme'

/** The category icons of `@capi/ui`, by their stored name. */
const ICONS: Record<string, LucideIcon> = {
  house: House,
  'key-round': KeyRound,
  sofa: Sofa,
  wrench: Wrench,
  hammer: Hammer,
  zap: Zap,
  flame: Flame,
  droplet: Droplet,
  wifi: Wifi,
  smartphone: Smartphone,
  tv: Tv,
  'shopping-cart': ShoppingCart,
  utensils: Utensils,
  coffee: Coffee,
  beer: Beer,
  car: Car,
  fuel: Fuel,
  bus: Bus,
  'train-front': TrainFront,
  bike: Bike,
  plane: Plane,
  'baggage-claim': BaggageClaim,
  repeat: Repeat,
  shield: Shield,
  'heart-pulse': HeartPulse,
  pill: Pill,
  stethoscope: Stethoscope,
  'shopping-bag': ShoppingBag,
  shirt: Shirt,
  scissors: Scissors,
  sparkles: Sparkles,
  ticket: Ticket,
  film: Film,
  music: Music,
  'gamepad-2': Gamepad2,
  dumbbell: Dumbbell,
  'book-open': BookOpen,
  'graduation-cap': GraduationCap,
  'party-popper': PartyPopper,
  baby: Baby,
  'paw-print': PawPrint,
  'flower-2': Flower2,
  gift: Gift,
  users: Users,
  'heart-handshake': HeartHandshake,
  landmark: Landmark,
  banknote: Banknote,
  receipt: Receipt,
  wallet: Wallet,
  tag: Tag,
  briefcase: Briefcase,
  'building-2': Building2,
  'hand-heart': HandHeart,
  'hand-coins': HandCoins,
  'undo-2': Undo2,
  coins: Coins,
  'arrow-left-right': ArrowLeftRight,
  'piggy-bank': PiggyBank,
  'trending-up': TrendingUp,
  'circle-help': CircleHelp,
}

/** Every icon name the app draws, in the order of the choice. */
export const CATEGORY_ICON_NAMES = Object.keys(ICONS)
export const isCategoryIcon = (name: string) => name in ICONS

/** A stored icon; an envelope's may be a country's flag. */
export function categoryIcon(name: string | null): LucideIcon {
  const flag = flagOf(name)
  if (flag) return flagComponent(flag)
  return (name ? ICONS[name] : undefined) ?? Tag
}

const account = (type: AccountType) => ({
  icon: accountGlyph(ACCOUNT_GLYPHS[type]),
  tone: ACCOUNT_TONES[type],
})

/** Each account type's solid icon, and its family's colour (#1723). */
export const ACCOUNT_ICONS: Record<
  AccountType,
  { icon: LucideIcon; tone: Tone }
> = {
  checking: account('checking'),
  savings: account('savings'),
  brokerage: account('brokerage'),
  securities: account('securities'),
  life_insurance: account('life_insurance'),
  employee_savings: account('employee_savings'),
  crypto: account('crypto'),
  meal_voucher: account('meal_voucher'),
  gift_card: account('gift_card'),
}

/**
 * An account's disc wherever it has one: its icon white on its type's full
 * colour (the owner's « Blanches sur couleur pleine », 2027-01-01).
 */
export function accountDisc(type: AccountType, theme: Theme) {
  const { icon, tone } = ACCOUNT_ICONS[type]
  return { icon, color: theme[tone], solid: true }
}
