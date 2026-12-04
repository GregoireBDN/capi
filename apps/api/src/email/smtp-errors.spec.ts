import { describe, expect, it } from 'vitest'
import {
  isTransientSmtpError,
  smtpErrorClass,
  SmtpTimeoutError,
  withTimeout,
} from './smtp-errors'

const error = (fields: object) =>
  Object.assign(new Error('550 <ami@exemple.test> refused'), fields)

describe('smtpErrorClass', () => {
  it.each([
    [{ code: 'EAUTH', responseCode: 535 }, 'EAUTH 535'],
    [{ code: 'ECONNECTION' }, 'ECONNECTION'],
    [{ responseCode: 421 }, 'SMTP 421'],
    [{}, 'UNKNOWN'],
    [{ code: 'ami@exemple.test' }, 'UNKNOWN'],
  ])('%o → %s', (fields, label) => {
    expect(smtpErrorClass(error(fields))).toBe(label)
  })

  it('names a timeout', () => {
    expect(smtpErrorClass(new SmtpTimeoutError())).toBe('TIMEOUT')
  })
})

describe('isTransientSmtpError', () => {
  it.each([
    [{ code: 'ECONNECTION' }, true],
    [{ code: 'ETIMEDOUT' }, true],
    [{ code: 'EENVELOPE', responseCode: 451 }, true],
    [{ code: 'EAUTH', responseCode: 535 }, false],
    [{ code: 'EENVELOPE', responseCode: 550 }, false],
    [{ code: 'EMESSAGE' }, false],
    [{}, false],
  ])('%o → %s', (fields, transient) => {
    expect(isTransientSmtpError(error(fields))).toBe(transient)
  })
})

describe('withTimeout', () => {
  it('rejects when the promise does not settle in time', async () => {
    await expect(withTimeout(new Promise(() => {}), 5)).rejects.toBeInstanceOf(
      SmtpTimeoutError,
    )
  })

  it('passes the value through', async () => {
    await expect(withTimeout(Promise.resolve(1), 50)).resolves.toBe(1)
  })
})
