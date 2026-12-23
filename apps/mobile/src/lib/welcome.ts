/** A sign-up just ended: the first screen is « Bienvenue », once. */
let next = false

export function welcomeNext() {
  next = true
}

export function takeWelcome(): boolean {
  const now = next
  next = false
  return now
}
