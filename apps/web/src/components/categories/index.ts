// Public surface of the categories components: what other folders and routes use. Import
// categories through this file only; its other files are internal (#971).
export {
  CategoryAvatar,
  categoryIconComponent,
  DEFAULT_CATEGORY_ICON,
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
export { IconPicker } from './IconPicker'
export { CATEGORY_PALETTE, DEFAULT_CATEGORY_COLOR } from './palette'
export { createCategory } from './queries'
