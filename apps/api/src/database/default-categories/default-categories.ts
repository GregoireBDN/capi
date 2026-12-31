import { FAMILY_COLORS } from '@capi/shared/palette'
import type { TransactionKind } from '#/database/schema/domain-enums'
import type { CategoryIcon } from '#/database/schema'

export interface DefaultCategory {
  /** Stable English snake_case identifier, referenced by rules and imports. */
  slug: string
  /** French display name (the UI is in French); the user may rename it. */
  name: string
  /** Category group. */
  kind: TransactionKind
  /** Lowercase `#rrggbb` hex; the user may change it. */
  color: string
  /** Icon of the category's rows (#266); the user may change it. */
  icon: CategoryIcon
}

/**
 * Starting taxonomy inserted by `pnpm db:seed` (see `seedDefaultCategories`).
 *
 * Colours: one hue for each family (#1722, `FAMILY_COLORS`), never one for each
 * category; the icon tells two of a family apart.
 *
 * Changing a `slug` here does not rename existing rows: the seed only inserts
 * missing slugs, so a renamed slug would be seeded as a new category.
 */
export const DEFAULT_CATEGORIES = [
  // Expenses
  {
    slug: 'rent',
    name: 'Loyer',
    kind: 'expense',
    color: FAMILY_COLORS.home,
    icon: 'house',
  },
  {
    slug: 'energy',
    name: 'Énergie',
    kind: 'expense',
    color: FAMILY_COLORS.home,
    icon: 'zap',
  },
  {
    slug: 'groceries',
    name: 'Courses',
    kind: 'expense',
    color: FAMILY_COLORS.eating,
    icon: 'shopping-cart',
  },
  {
    slug: 'restaurants_cafes',
    name: 'Restaurants & cafés',
    kind: 'expense',
    color: FAMILY_COLORS.eating,
    icon: 'utensils',
  },
  {
    slug: 'transport',
    name: 'Transport',
    kind: 'expense',
    color: FAMILY_COLORS.moving,
    icon: 'train-front',
  },
  {
    slug: 'insurance',
    name: 'Assurances',
    kind: 'expense',
    color: FAMILY_COLORS.home,
    icon: 'shield',
  },
  {
    slug: 'telecom',
    name: 'Télécom',
    kind: 'expense',
    color: FAMILY_COLORS.home,
    icon: 'smartphone',
  },
  {
    slug: 'health',
    name: 'Santé',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'heart-pulse',
  },
  {
    slug: 'shopping',
    name: 'Shopping',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'shopping-bag',
  },
  {
    slug: 'leisure',
    name: 'Loisirs',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'ticket',
  },
  // The gym, a club, a licence (the owner, 2026-12-30).
  {
    slug: 'sport',
    name: 'Sport',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'dumbbell',
  },
  // Apps, software, storage, hosting: a subscription is filed by its
  // subject, never under a category of its own (#1772).
  {
    slug: 'digital',
    name: 'Numérique',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'wifi',
  },
  {
    slug: 'travel',
    name: 'Voyages',
    kind: 'expense',
    color: FAMILY_COLORS.moving,
    icon: 'plane',
  },
  {
    slug: 'bank_fees',
    name: 'Frais bancaires',
    kind: 'expense',
    color: FAMILY_COLORS.bank,
    icon: 'landmark',
  },
  {
    slug: 'cash_withdrawal',
    name: "Retraits d'espèces",
    kind: 'expense',
    color: FAMILY_COLORS.bank,
    icon: 'banknote',
  },
  {
    slug: 'taxes',
    name: 'Impôts',
    kind: 'expense',
    color: FAMILY_COLORS.bank,
    icon: 'receipt',
  },
  {
    slug: 'gifts',
    name: 'Cadeaux',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'gift',
  },
  /**
   * Money exchanged with a partner to split household costs (paying back
   * their share, or receiving ours). Filed as `expense`, not `transfer`:
   * - `transfer` is reserved for moves between the user's *own* accounts; a
   *   partner's account is not one of them.
   * - Netting these flows against expenses gives the user's real share of
   *   shared costs. As a `transfer`, a partner paying back half the rent would
   *   be ignored and the full rent would count as spending; as `income` it
   *   would inflate income instead.
   */
  {
    slug: 'shared_expenses',
    name: 'Dépenses partagées',
    kind: 'expense',
    color: FAMILY_COLORS.home,
    icon: 'users',
  },
  /**
   * What was left on a gift card the day it expired (#941): written off by
   * the card's closing, one-off like its credit.
   */
  {
    slug: 'gift_card_lost',
    name: 'Carte cadeau perdue',
    kind: 'expense',
    color: FAMILY_COLORS.leisure,
    icon: 'gift',
  },
  {
    slug: 'other_expenses',
    name: 'Autres dépenses',
    kind: 'expense',
    color: FAMILY_COLORS.other,
    icon: 'tag',
  },

  // Income
  {
    slug: 'salary',
    name: 'Salaire',
    kind: 'income',
    color: FAMILY_COLORS.income,
    icon: 'briefcase',
  },
  {
    slug: 'family_support',
    name: 'Aide familiale',
    kind: 'income',
    color: FAMILY_COLORS.income,
    icon: 'hand-heart',
  },
  /**
   * Meal vouchers credited by the employer on the « Titres-restaurant »
   * card (#298): income of the `meal_voucher` account, whose payments are
   * expenses in their real category (restaurants, groceries).
   */
  {
    slug: 'meal_vouchers',
    name: 'Titres-restaurant',
    kind: 'income',
    color: FAMILY_COLORS.income,
    icon: 'utensils',
  },
  /**
   * A gift card or voucher received (#941): the credit of a `gift_card`
   * account, always one-off (database trigger), whose purchases are expenses
   * in their real category.
   */
  {
    slug: 'gift_cards',
    name: 'Cartes cadeaux',
    kind: 'income',
    color: FAMILY_COLORS.income,
    icon: 'gift',
  },
  /** Public benefits, e.g. housing benefit (APL). */
  {
    slug: 'benefits',
    name: 'Aides & allocations',
    kind: 'income',
    color: FAMILY_COLORS.income,
    icon: 'hand-coins',
  },
  // No « Remboursements » (#1834): a refund is money in filed in the category
  // it pays back, deducted from its spending, never an income.
  {
    slug: 'other_income',
    name: 'Autres revenus',
    kind: 'income',
    color: FAMILY_COLORS.income,
    icon: 'coins',
  },

  // Transfers between the user's own accounts (never counted in stats)
  {
    slug: 'internal_transfer',
    name: 'Virement interne',
    kind: 'transfer',
    color: FAMILY_COLORS.other,
    icon: 'arrow-left-right',
  },
  {
    slug: 'savings_transfer',
    name: 'Épargne',
    kind: 'transfer',
    color: FAMILY_COLORS.savings,
    icon: 'piggy-bank',
  },
  {
    slug: 'investment_transfer',
    name: 'Investissement',
    kind: 'transfer',
    color: FAMILY_COLORS.invested,
    icon: 'trending-up',
  },
] as const satisfies readonly DefaultCategory[]
