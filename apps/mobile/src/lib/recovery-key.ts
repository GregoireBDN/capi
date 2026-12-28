/** Who was offered the recovery key since the app was opened. */
let offeredTo: string | null = null

/** Whether `userId` was offered the key, or put it off, in this opening. */
export const recoveryKeyOffered = (userId: string): boolean =>
  offeredTo === userId

/**
 * The key was offered to `userId`, by its panel on the home screen or on
 * the welcome's last screen (#1568): not again until the app is opened anew.
 */
export function recoveryKeyWasOffered(userId: string) {
  offeredTo = userId
}
