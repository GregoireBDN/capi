// Public surface of the categories domain: what other domains use. Import
// categories through this file only; its other files are internal (#971).
export { CategoriesModule } from './categories.module'
export {
  CategorizationRulesService,
  type RuleSet,
} from './categorization-rules.service'
export { CATEGORY_ICON_DOC, type CategoryIcon } from './category-icons'
export { categorize, defaultKind } from './rules/categorize'
export { seedDefaultCategories } from './seed-default-categories'
