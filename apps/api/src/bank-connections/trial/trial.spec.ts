import { describe, expect, it } from 'vitest'
import type { ParsedRow } from '#/imports'
import { EnableBankingConnector } from '../enable-banking/enable-banking.connector'
import {
  enableBankingAnswer,
  fakeFetch,
  TEST_APP,
} from '../testing/enable-banking-fake'
import { compareWithExport } from './compare-with-export'
import { runTrial } from './run-trial'
import { codeFromAddress, parseTrialArgs, TrialUsageError } from './trial-cli'

const row = (
  bookingDate: string,
  amountCents: number,
  rawLabel: string,
): ParsedRow => ({
  lineNumber: 1,
  bookingDate,
  valueDate: null,
  amountCents,
  balanceAfterCents: null,
  rawLabel,
})
const BAKERY = 'PAIEMENT CB 0112 PARIS BOULANGERIE FICTIVE'

describe('compareWithExport', () => {
  it('counts each way an operation meets the export', () => {
    const comparison = compareWithExport(
      [
        row('2026-12-01', -1250, BAKERY),
        row('2026-12-01', -1250, BAKERY),
        row('2026-12-02', -900, 'CAFE FICTIF'),
        row('2026-12-03', -4000, 'CARTE XYZ'),
        row('2026-12-06', -700, 'PRESSE FICTIVE'),
        row('2026-12-09', -100, 'INCONNU'),
      ],
      [
        row('2026-12-01', -1250, BAKERY),
        row('2026-12-01', -1250, BAKERY),
        row('2026-12-02', -900, 'PAIEMENT CB 0112 LYON CAFE FICTIF CARTE 1234'),
        row('2026-12-03', -4000, 'GARAGE FICTIF'),
        row('2026-12-04', -700, 'PRESSE FICTIVE'),
        row('2026-12-09', -5555, 'AUTRE'),
      ],
    )
    expect(comparison).toMatchObject({
      days: { from: '2026-12-01', to: '2026-12-09' },
      exact: 2,
      probable: 1,
      sameDayOtherLabel: 1,
      nearDay: 1,
      onlyConnection: 1,
      onlyExport: 1,
      balancesFollow: null,
    })
  })

  it('compares the days both cover only', () => {
    const comparison = compareWithExport(
      [
        row('2026-12-05', -100, 'A FICTIF'),
        row('2026-12-08', -200, 'B FICTIF'),
      ],
      [
        row('2026-12-01', -300, 'C FICTIF'),
        row('2026-12-05', -100, 'A FICTIF'),
      ],
    )
    expect(comparison).toMatchObject({
      days: { from: '2026-12-05', to: '2026-12-05' },
      connection: 1,
      export: 1,
      exact: 1,
    })
    expect(compareWithExport([], []).days).toBeNull()
  })
})

describe('trial arguments', () => {
  it('takes the application id from the key file’s name', () => {
    expect(
      parseTrialArgs(
        ['--', '--key', 'k/app-1.pem', '--csv', 'cic.csv'],
        '/home',
      ),
    ).toMatchObject({
      key: '/home/k/app-1.pem',
      csv: '/home/cic.csv',
      applicationId: 'app-1',
      bank: 'CIC',
    })
    expect(parseTrialArgs(['--help'], '/')).toBeNull()
    expect(() => parseTrialArgs([], '/')).toThrow(TrialUsageError)
  })

  it('takes the code of the answer to its own request only', () => {
    expect(codeFromAddress('https://x.example/?state=s&code=c ', 's')).toBe('c')
    for (const address of [
      'c',
      'https://x.example/?state=other&code=c',
      'https://x.example/?state=s&error=access_denied',
    ]) {
      expect(() => codeFromAddress(address, 's')).toThrow(TrialUsageError)
    }
  })
})

describe('runTrial', () => {
  const run = async (answer: (state: string) => string) => {
    let state = ''
    const { fetchFn, calls } = fakeFetch((call) => {
      if (call.url.pathname === '/auth') {
        state = (call.body as { state: string }).state
      }
      return enableBankingAnswer(call)
    })
    const said: string[] = []
    const result = runTrial(
      new EnableBankingConnector(TEST_APP, fetchFn),
      {
        say: (text) => void said.push(text),
        ask: () => Promise.resolve(answer(state)),
      },
      {
        options: { bank: 'cic', redirectUrl: 'https://localhost/capi' },
        exportRows: [
          row('2026-12-01', -1250, BAKERY),
          row('2026-12-01', -1250, BAKERY),
        ],
      },
    )
    await result
    return { said: said.join('\n'), calls }
  }

  it('prints counts, never what was bought or for how much, then ends the consent', async () => {
    const { said, calls } = await run(
      (state) => `https://localhost/capi?state=${state}&code=code-1`,
    )
    expect(said).toContain('Already known (exact)    2')
    expect(said).toContain('Consent ended')
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE' })
    for (const secret of ['BOULANGERIE', 'SALAIRE', '12.5', '1250', '2000']) {
      expect(said).not.toContain(secret)
    }
  })

  it('reads nothing on an answer that is not its own', async () => {
    await expect(
      run(() => 'https://localhost/capi?state=other&code=code-1'),
    ).rejects.toThrow(TrialUsageError)
  })
})
