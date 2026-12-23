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
  KIND_TILES,
} from './CategoryPicker'
export { ColorPalette } from './ColorPalette'
export { categoryErrorMessage } from './errors'
export {
  type IconChoice,
  IconChoiceRow,
  IconChoiceSheet,
} from './IconChoiceSheet'
export { IconField } from './IconField'
export { IconPicker } from './IconPicker'
export { DEFAULT_CATEGORY_COLOR, NO_CATEGORY } from './palette'
export { createCategory, manualSuggestionsQuery } from './queries'
