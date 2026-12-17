/** `Authorization: Bearer <token>` → the token; another scheme → `''` (rejected); no header → undefined. */
export function readBearerToken(
  header: string | undefined,
): string | undefined {
  if (header === undefined) return undefined
  const match = /^Bearer[ ]+(\S+)[ ]*$/i.exec(header)
  return match ? match[1] : ''
}
