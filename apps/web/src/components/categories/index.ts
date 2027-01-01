// Public surface of components/categories: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export {
  CategoryAvatar,
  categoryIconComponent,
  DEFAULT_CATEGORY_ICON,
  searchCategoryIcons,
} from './category-icons'
export {
  CategoryField,
  type CategoryHabit,
  CategoryPicker,
  CategoryPickerSheet,
} from './CategoryPicker'
export { CategoryTile } from './CategoryPickerList'
export { colorPages, type ColorStep } from './ColorPalette'
export { categoryErrorMessage } from './errors'
export { IconBadgeField } from './IconBadgeField'
export { type IconChoice, IconChoiceSheet } from './IconChoiceSheet'
export { IdentityCard } from './IdentityCard'
export { type EnvelopeIconKey, IconOrFlagPicker } from './IconOrFlagPicker'
export { KIND_TILES, REFUND_COLOR } from './kind-tiles'
export { NO_CATEGORY } from './palette'
export { createCategory, manualSuggestionsQuery } from './queries'
