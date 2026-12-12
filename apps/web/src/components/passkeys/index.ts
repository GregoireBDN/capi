// Public surface of components/passkeys: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { PasskeySheet } from './PasskeySheet'
export { passkeysQuery } from './queries'
export { passkeyErrorMessage, passkeyKeys, renamePasskey, revokePasskey } from './queries'
