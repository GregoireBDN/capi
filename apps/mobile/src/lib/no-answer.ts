/**
 * Why Capi got no answer at all (#1350): the phone has no network, or it has
 * one and the server stays silent. Asked of the phone itself, never guessed
 * from the failed call.
 */
export type NoAnswer = 'offline' | 'server'

/**
 * Both servers are reached over Tailscale until the public go-live
 * (ADR 0010): a silent server is then, most often, Tailscale switched off.
 * Set to false with the public address, and the hint is gone everywhere.
 */
const BEHIND_TAILSCALE = true as boolean

/** One short line under the title, saying what to do about it. */
export const NO_ANSWER_NOTES: Record<NoAnswer, string> = {
  offline: 'Vérifie ton Wi-Fi ou ton réseau mobile.',
  server: BEHIND_TAILSCALE
    ? 'Tailscale est allumé ? Sinon, réessaie dans un instant.'
    : 'Réessaie dans un instant.',
}

/** What the phone says of its network; a phone that cannot say has one. */
export const noAnswerOf = (state: {
  isConnected?: boolean
  isInternetReachable?: boolean
}): NoAnswer =>
  state.isConnected === false || state.isInternetReachable === false
    ? 'offline'
    : 'server'
