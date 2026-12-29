/**
 * Whether Google signs in to the app, and is linked from it. Off for the
 * testers' app: Apple (guideline 4.8) wants an equivalent login beside a
 * third-party one, and Apple's own is #897. The website keeps both. An
 * account linked there still sees it in Sécurité, and unlinks it; « Photo
 * Google » signs nobody in and stays.
 */
export const GOOGLE_SIGNS_IN = false as boolean
