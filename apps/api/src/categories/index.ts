// Public surface of the categories domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { CategoriesModule } from './categories.module'
export {
  CategorizationRulesService,
  type RuleSet,
} from './categorization-rules.service'
export { CATEGORY_ICON_DOC, type CategoryIcon } from './category-icons'
export { defaultKind } from './rules/categorize'
export { fileTransaction } from './rules/file-transaction'
