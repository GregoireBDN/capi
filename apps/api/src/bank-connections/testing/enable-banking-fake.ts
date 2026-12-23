import { generateKeyPairSync } from 'node:crypto'

/** A stand-in of Enable Banking's API for specs. Synthetic data only. */

export const TEST_APP = {
  applicationId: 'app-1',
  ...generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  }),
}

export interface FakeCall {
  method: string
  url: URL
  authorization: string
  body: unknown
}

export interface FakeAnswer {
  status?: number
  body: unknown
}

/** A `fetch` that answers from `answer`, and the calls it got. */
export function fakeFetch(answer: (call: FakeCall) => FakeAnswer) {
  const calls: FakeCall[] = []
  const fetchFn = ((input: string, init: RequestInit) => {
    const call: FakeCall = {
      method: init.method ?? 'GET',
      url: new URL(input),
      authorization: new Headers(init.headers).get('authorization') ?? '',
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    }
    calls.push(call)
    const { status = 200, body } = answer(call)
    return Promise.resolve(new Response(JSON.stringify(body), { status }))
  }) as typeof fetch
  return { fetchFn, calls }
}

/** A booked card payment of 12.50 € on 1 December, unless said otherwise. */
export function transaction(changes: object = {}) {
  return {
    entry_reference: 'ref-1',
    status: 'BOOK',
    credit_debit_indicator: 'DBIT',
    transaction_amount: { currency: 'EUR', amount: '12.50' },
    booking_date: '2026-12-01',
    value_date: '2026-12-02',
    remittance_information: ['PAIEMENT CB 0112 PARIS', 'BOULANGERIE FICTIVE'],
    ...changes,
  }
}

/** Two pages of transactions behind a bank that gives its consent. */
export function enableBankingAnswer({ method, url }: FakeCall): FakeAnswer {
  if (url.pathname === '/aspsps') {
    return {
      body: {
        aspsps: [
          { name: 'CIC', country: 'FR', maximum_consent_validity: 15_552_000 },
        ],
      },
    }
  }
  if (url.pathname === '/auth') {
    return { body: { url: 'https://bank.example/consent' } }
  }
  if (url.pathname === '/sessions') {
    return {
      body: {
        session_id: 'session-1',
        access: { valid_until: '2027-01-31T00:00:00.000000+00:00' },
        accounts: [
          {
            uid: 'account-1',
            identification_hash: 'hash-1',
            cash_account_type: 'CACC',
            currency: 'EUR',
          },
          { uid: null, cash_account_type: 'SVGS', currency: 'EUR' },
        ],
      },
    }
  }
  if (method === 'DELETE') return { body: { message: 'OK' } }
  return url.searchParams.has('continuation_key')
    ? { body: { transactions: SECOND_PAGE, continuation_key: null } }
    : { body: { transactions: FIRST_PAGE, continuation_key: 'page-2' } }
}

const FIRST_PAGE = [
  transaction({ status: 'PDNG' }),
  transaction(),
  // The same payment twice on one day is two payments.
  transaction({ entry_reference: 'ref-2' }),
  transaction({ booking_date: '2026-10-01' }),
  // Made before the days a spec asks for, booked in them.
  transaction({ transaction_date: '2026-10-31', booking_date: '2026-11-02' }),
]
const SECOND_PAGE = [
  transaction({
    credit_debit_indicator: 'CRDT',
    transaction_amount: { currency: 'EUR', amount: '2000' },
    remittance_information: ['VIR SALAIRE\nEMPLOYEUR FICTIF'],
  }),
  transaction({ transaction_amount: { currency: 'USD', amount: '3.00' } }),
]
