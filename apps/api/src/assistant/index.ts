// Public surface of the assistant domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { INTENT_IDS, intentOf, type IntentId } from './intents'
export { recogniseByWords, type Recognised } from './recognise'
export {
  readDetails,
  type KnownNames,
  type QuestionDetails,
} from './reading/details'
