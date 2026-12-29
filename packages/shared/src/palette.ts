/**
 * One hue for each family of categories (#1722, the owner's « Une couleur par
 * famille »): what is alike looks alike, and the icon tells two of a family
 * apart. The accounts and the charts take theirs from here too.
 */
export const FAMILY_COLORS = {
  /** Groceries, restaurants. */
  eating: '#eb6834',
  /** Rent, energy, telecom, insurance, and what is shared of them. */
  home: '#2a78d6',
  /** Transport, fuel, travel. */
  moving: '#1baf7a',
  /** Shopping, leisure, gifts, subscriptions, health. */
  leisure: '#d9578c',
  /** Taxes, fees, cash. */
  bank: '#6250d6',
  /** Money in, whatever it is. */
  income: '#15803d',
  /** Money put aside: the user's own still. */
  savings: '#2a78d6',
  /** Money invested, the violet of « Investissements » on Patrimoine. */
  invested: '#6250d6',
  /** In no family. */
  other: '#8a8f9c',
} as const

/** Swatches offered for a category: the families' first, then a few more. */
export const CATEGORY_PALETTE = [
  { value: FAMILY_COLORS.home, label: 'Bleu' },
  { value: FAMILY_COLORS.eating, label: 'Orange' },
  { value: FAMILY_COLORS.moving, label: 'Vert d’eau' },
  { value: FAMILY_COLORS.leisure, label: 'Rose' },
  { value: FAMILY_COLORS.bank, label: 'Violet' },
  { value: FAMILY_COLORS.income, label: 'Vert' },
  { value: '#eda100', label: 'Jaune' },
  { value: '#e34948', label: 'Rouge' },
  { value: FAMILY_COLORS.other, label: 'Gris' },
] as const

export const DEFAULT_CATEGORY_COLOR = CATEGORY_PALETTE[0].value
