/**
 * What an SMTP failure may say about itself (#677). Nodemailer errors carry a
 * `code` (`ECONNECTION`, `EAUTH`, `EENVELOPE`…) and, once the server answered,
 * a `responseCode` (`421`, `550`…); their `message` and `response` may quote
 * the recipient (« 550 <ami@exemple.fr>: unknown user »), so they are never
 * read, logged or returned: only the class built here is.
 */

/** Connection problems and SMTP 4xx answers: worth another try. */
const TRANSIENT_CODES = new Set([
  'ECONNECTION',
  'ECONNREFUSED',
  'ECONNRESET',
  'EDNS',
  'ESOCKET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'EHOSTUNREACH',
])

interface SmtpLikeError {
  code?: unknown
  responseCode?: unknown
}

function fieldsOf(error: unknown): SmtpLikeError {
  return typeof error === 'object' && error !== null
    ? (error as SmtpLikeError)
    : {}
}

/** `code` when it looks like one (letters, digits, `_`), else null. */
function codeOf(error: unknown): string | null {
  const { code } = fieldsOf(error)
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,31}$/.test(code)
    ? code
    : null
}

function responseCodeOf(error: unknown): number | null {
  const { responseCode } = fieldsOf(error)
  return typeof responseCode === 'number' &&
    Number.isInteger(responseCode) &&
    responseCode >= 200 &&
    responseCode < 600
    ? responseCode
    : null
}

/**
 * A short, safe label of the failure: `EAUTH 535`, `ECONNECTION`,
 * `TIMEOUT`, or `UNKNOWN`. Never the error's message.
 */
export function smtpErrorClass(error: unknown): string {
  const code = codeOf(error)
  const responseCode = responseCodeOf(error)
  if (code && responseCode) return `${code} ${responseCode}`
  if (code) return code
  if (responseCode) return `SMTP ${responseCode}`
  if (error instanceof SmtpTimeoutError) return 'TIMEOUT'
  return 'UNKNOWN'
}

/**
 * Worth retrying: the server was unreachable or answered 4xx (« try again
 * later »). An authentication failure, a refused recipient (5xx) or a
 * malformed message fails the same way every time.
 */
export function isTransientSmtpError(error: unknown): boolean {
  if (error instanceof SmtpTimeoutError) return true
  const responseCode = responseCodeOf(error)
  if (responseCode !== null) return responseCode >= 400 && responseCode < 500
  const code = codeOf(error)
  return code !== null && TRANSIENT_CODES.has(code)
}

/** Raised by `withTimeout` when the SMTP server does not answer in time. */
export class SmtpTimeoutError extends Error {
  constructor() {
    super('SMTP did not answer in time')
    this.name = 'SmtpTimeoutError'
  }
}

/** `promise`, or a `SmtpTimeoutError` after `ms`. */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new SmtpTimeoutError()), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * An email that could not be sent after its tries. Its message names the
 * kind and the class only, so whoever logs it logs nothing private.
 */
export class EmailSendError extends Error {
  constructor(
    readonly kind: string,
    readonly errorClass: string,
    readonly attempts: number,
  ) {
    super(`${kind} email not sent after ${attempts} tries (${errorClass})`)
    this.name = 'EmailSendError'
  }
}
