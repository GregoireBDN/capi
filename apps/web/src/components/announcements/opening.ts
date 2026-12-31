let passed = false

/** This opening began with the welcome: no message before the next one. */
export const passThisOpening = () => {
  passed = true
}
export const passedThisOpening = () => passed
