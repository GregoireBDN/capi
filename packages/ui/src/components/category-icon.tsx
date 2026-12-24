import {
  ArrowLeftRightIcon,
  BabyIcon,
  BaggageClaimIcon,
  BanknoteIcon,
  BeerIcon,
  BikeIcon,
  BookOpenIcon,
  BriefcaseIcon,
  Building2Icon,
  BusIcon,
  CarIcon,
  CircleHelpIcon,
  CoffeeIcon,
  CoinsIcon,
  DropletIcon,
  DumbbellIcon,
  FilmIcon,
  FlameIcon,
  Flower2Icon,
  FuelIcon,
  Gamepad2Icon,
  GiftIcon,
  GraduationCapIcon,
  HammerIcon,
  HandCoinsIcon,
  HandHeartIcon,
  HeartHandshakeIcon,
  HeartPulseIcon,
  HouseIcon,
  KeyRoundIcon,
  LandmarkIcon,
  MusicIcon,
  PartyPopperIcon,
  PawPrintIcon,
  PiggyBankIcon,
  PillIcon,
  PlaneIcon,
  ReceiptIcon,
  RepeatIcon,
  ScissorsIcon,
  ShieldIcon,
  ShirtIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  SmartphoneIcon,
  SofaIcon,
  SparklesIcon,
  StethoscopeIcon,
  TagIcon,
  TicketIcon,
  TrainFrontIcon,
  TrendingUpIcon,
  TvIcon,
  Undo2Icon,
  UsersIcon,
  UtensilsIcon,
  WalletIcon,
  WifiIcon,
  WrenchIcon,
  ZapIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { CATEGORY_ICON_LABELS } from '@capi/shared/category-icon-labels'
import { cn } from '../lib/utils'
import { IconDisc } from './icon-disc'

/**
 * Every icon a category can take (#266, #287), keyed by its Lucide name, with
 * its French name for the picker (`@capi/shared/category-icon-labels`, read by
 * the phone app too). The API accepts exactly these keys
 * (`apps/api/src/categories/category-icons.ts`, same order): the picker and
 * `CategoryIcon` both read this one module, so lucide is never imported
 * dynamically.
 */
const CATEGORY_ICONS = {
  house: { icon: HouseIcon, label: CATEGORY_ICON_LABELS.house },
  'key-round': { icon: KeyRoundIcon, label: CATEGORY_ICON_LABELS['key-round'] },
  sofa: { icon: SofaIcon, label: CATEGORY_ICON_LABELS.sofa },
  wrench: { icon: WrenchIcon, label: CATEGORY_ICON_LABELS.wrench },
  hammer: { icon: HammerIcon, label: CATEGORY_ICON_LABELS.hammer },
  zap: { icon: ZapIcon, label: CATEGORY_ICON_LABELS.zap },
  flame: { icon: FlameIcon, label: CATEGORY_ICON_LABELS.flame },
  droplet: { icon: DropletIcon, label: CATEGORY_ICON_LABELS.droplet },
  wifi: { icon: WifiIcon, label: CATEGORY_ICON_LABELS.wifi },
  smartphone: { icon: SmartphoneIcon, label: CATEGORY_ICON_LABELS.smartphone },
  tv: { icon: TvIcon, label: CATEGORY_ICON_LABELS.tv },
  'shopping-cart': {
    icon: ShoppingCartIcon,
    label: CATEGORY_ICON_LABELS['shopping-cart'],
  },
  utensils: { icon: UtensilsIcon, label: CATEGORY_ICON_LABELS.utensils },
  coffee: { icon: CoffeeIcon, label: CATEGORY_ICON_LABELS.coffee },
  beer: { icon: BeerIcon, label: CATEGORY_ICON_LABELS.beer },
  car: { icon: CarIcon, label: CATEGORY_ICON_LABELS.car },
  fuel: { icon: FuelIcon, label: CATEGORY_ICON_LABELS.fuel },
  bus: { icon: BusIcon, label: CATEGORY_ICON_LABELS.bus },
  'train-front': {
    icon: TrainFrontIcon,
    label: CATEGORY_ICON_LABELS['train-front'],
  },
  bike: { icon: BikeIcon, label: CATEGORY_ICON_LABELS.bike },
  plane: { icon: PlaneIcon, label: CATEGORY_ICON_LABELS.plane },
  'baggage-claim': {
    icon: BaggageClaimIcon,
    label: CATEGORY_ICON_LABELS['baggage-claim'],
  },
  repeat: { icon: RepeatIcon, label: CATEGORY_ICON_LABELS.repeat },
  shield: { icon: ShieldIcon, label: CATEGORY_ICON_LABELS.shield },
  'heart-pulse': {
    icon: HeartPulseIcon,
    label: CATEGORY_ICON_LABELS['heart-pulse'],
  },
  pill: { icon: PillIcon, label: CATEGORY_ICON_LABELS.pill },
  stethoscope: {
    icon: StethoscopeIcon,
    label: CATEGORY_ICON_LABELS.stethoscope,
  },
  'shopping-bag': {
    icon: ShoppingBagIcon,
    label: CATEGORY_ICON_LABELS['shopping-bag'],
  },
  shirt: { icon: ShirtIcon, label: CATEGORY_ICON_LABELS.shirt },
  scissors: { icon: ScissorsIcon, label: CATEGORY_ICON_LABELS.scissors },
  sparkles: { icon: SparklesIcon, label: CATEGORY_ICON_LABELS.sparkles },
  ticket: { icon: TicketIcon, label: CATEGORY_ICON_LABELS.ticket },
  film: { icon: FilmIcon, label: CATEGORY_ICON_LABELS.film },
  music: { icon: MusicIcon, label: CATEGORY_ICON_LABELS.music },
  'gamepad-2': { icon: Gamepad2Icon, label: CATEGORY_ICON_LABELS['gamepad-2'] },
  dumbbell: { icon: DumbbellIcon, label: CATEGORY_ICON_LABELS.dumbbell },
  'book-open': { icon: BookOpenIcon, label: CATEGORY_ICON_LABELS['book-open'] },
  'graduation-cap': {
    icon: GraduationCapIcon,
    label: CATEGORY_ICON_LABELS['graduation-cap'],
  },
  'party-popper': {
    icon: PartyPopperIcon,
    label: CATEGORY_ICON_LABELS['party-popper'],
  },
  baby: { icon: BabyIcon, label: CATEGORY_ICON_LABELS.baby },
  'paw-print': { icon: PawPrintIcon, label: CATEGORY_ICON_LABELS['paw-print'] },
  'flower-2': { icon: Flower2Icon, label: CATEGORY_ICON_LABELS['flower-2'] },
  gift: { icon: GiftIcon, label: CATEGORY_ICON_LABELS.gift },
  users: { icon: UsersIcon, label: CATEGORY_ICON_LABELS.users },
  'heart-handshake': {
    icon: HeartHandshakeIcon,
    label: CATEGORY_ICON_LABELS['heart-handshake'],
  },
  landmark: { icon: LandmarkIcon, label: CATEGORY_ICON_LABELS.landmark },
  banknote: { icon: BanknoteIcon, label: CATEGORY_ICON_LABELS.banknote },
  receipt: { icon: ReceiptIcon, label: CATEGORY_ICON_LABELS.receipt },
  wallet: { icon: WalletIcon, label: CATEGORY_ICON_LABELS.wallet },
  tag: { icon: TagIcon, label: CATEGORY_ICON_LABELS.tag },
  briefcase: { icon: BriefcaseIcon, label: CATEGORY_ICON_LABELS.briefcase },
  'building-2': {
    icon: Building2Icon,
    label: CATEGORY_ICON_LABELS['building-2'],
  },
  'hand-heart': {
    icon: HandHeartIcon,
    label: CATEGORY_ICON_LABELS['hand-heart'],
  },
  'hand-coins': {
    icon: HandCoinsIcon,
    label: CATEGORY_ICON_LABELS['hand-coins'],
  },
  'undo-2': { icon: Undo2Icon, label: CATEGORY_ICON_LABELS['undo-2'] },
  coins: { icon: CoinsIcon, label: CATEGORY_ICON_LABELS.coins },
  'arrow-left-right': {
    icon: ArrowLeftRightIcon,
    label: CATEGORY_ICON_LABELS['arrow-left-right'],
  },
  'piggy-bank': {
    icon: PiggyBankIcon,
    label: CATEGORY_ICON_LABELS['piggy-bank'],
  },
  'trending-up': {
    icon: TrendingUpIcon,
    label: CATEGORY_ICON_LABELS['trending-up'],
  },
  'circle-help': {
    icon: CircleHelpIcon,
    label: CATEGORY_ICON_LABELS['circle-help'],
  },
} as const satisfies Record<string, { icon: LucideIcon; label: string }>

/** Lucide name of a category icon (the API's `CategoryIcon` enum). */
type CategoryIconName = keyof typeof CATEGORY_ICONS

/** Icon names in the picker's order (grouped by theme). */
const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS) as CategoryIconName[]

function isCategoryIconName(name: string): name is CategoryIconName {
  return Object.hasOwn(CATEGORY_ICONS, name)
}

/**
 * The component of a stored icon name; `fallback` (a tag by default) when
 * there is none or the name is unknown.
 */
function categoryIconComponent(
  name: string | null | undefined,
  fallback: LucideIcon = TagIcon,
): LucideIcon {
  return name && isCategoryIconName(name) ? CATEGORY_ICONS[name].icon : fallback
}

type CategoryIconProps = {
  /** Stored icon name; null or unknown → `fallback`. */
  icon?: string | null
  /**
   * Category colour, any CSS colour (`#d97706`, `var(--chart-other)`). Null
   * (unknown or deleted category) → a neutral tile.
   */
  color?: string | null
  /**
   * `sm` for legends and chips (about a line of small text high), `md` for
   * list rows (default).
   */
  size?: 'sm' | 'md'
  /** Glyph drawn without an icon (default: a tag). */
  fallback?: LucideIcon
  /**
   * Accessible name. Leave it out when the category name is written beside
   * the icon (the usual case): the icon is then hidden from screen readers.
   */
  label?: string
  className?: string
}

const SIZES = {
  sm: { tile: 'size-[1.15rem] rounded-[0.3rem] [&_svg]:size-[0.7rem]' },
  md: { tile: 'size-7 rounded-lg [&_svg]:size-[0.85rem]' },
} as const

/**
 * CategoryIcon
 * A category's icon in a rounded tile tinted with its colour: the glyph in
 * the colour (nudged towards the text colour, so it stays readable in light
 * and dark), the tile at ~14 % of it. Use it wherever a category is named.
 *
 * @example
 * <CategoryIcon icon={category.icon} color={category.color} />
 * <CategoryIcon icon={null} color={null} fallback={CircleHelpIcon} size="sm" />
 */
function CategoryIcon({
  icon,
  color,
  size = 'md',
  fallback,
  label,
  className,
}: CategoryIconProps) {
  const Glyph = categoryIconComponent(icon, fallback)
  // The one disc of the library (#1101), as a tinted tile sized in rem.
  return (
    <IconDisc
      data-slot="category-icon"
      data-size={size}
      color={color}
      tone="tint"
      shape="tile"
      label={label}
      className={cn('font-normal', SIZES[size].tile, className)}
    >
      <Glyph aria-hidden />
    </IconDisc>
  )
}

export {
  CATEGORY_ICON_NAMES,
  CATEGORY_ICONS,
  CategoryIcon,
  categoryIconComponent,
  isCategoryIconName,
  type CategoryIconName,
  type CategoryIconProps,
}
