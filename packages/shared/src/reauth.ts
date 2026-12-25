/**
 * The API's 403 message when a route needs a fresh session: a password or
 * passkey sign-in within the last 5 minutes (adding or revoking a passkey,
 * creating an access token, deleting an account).
 */
export const REAUTH_API_MESSAGE = 'Recent authentication required'
