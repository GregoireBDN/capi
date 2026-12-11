// Public surface of components/oauth: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { ConsentCard } from './ConsentCard'
export {
  authorizeParams,
  connectorUrlQuery,
  grantErrorMessage,
  grantsQuery,
  oauthAuditQuery,
  oauthKeys,
  revokeGrant,
} from './queries'
