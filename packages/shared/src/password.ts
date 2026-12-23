/** Same rules as the API (`NewPasswordField`). */
export const PASSWORD_MIN_LENGTH = 12
/** Bcrypt ignores the rest; an accent takes 2 bytes. */
export const PASSWORD_MAX_BYTES = 72

/** The bytes of `text` in UTF-8, without `TextEncoder` (no DOM types here). */
function utf8Length(text: string): number {
  let bytes = 0
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return bytes
}

/** Why a password being set is refused before it is sent, or null. */
export function newPasswordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH)
    return `Au moins ${PASSWORD_MIN_LENGTH} caractères`
  if (utf8Length(password) > PASSWORD_MAX_BYTES)
    return `Trop long : ${PASSWORD_MAX_BYTES} octets au plus (un accent en compte 2)`
  return null
}

/** The new password is in the API's list of leaked ones (#567). */
export const isBreachedPassword = (error: unknown) =>
  JSON.stringify(error ?? '').includes('list of breached passwords')

/** Shown under the password field then. */
export const BREACHED_PASSWORD_LABEL = 'Trop connu, déjà fuité ailleurs'
