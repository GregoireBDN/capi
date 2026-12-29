/**
 * Synthetic exports of the banks that write more than a header and rows
 * (#1653, #1654): their layout as public pages describe it (named in each
 * parser), every label, name and amount invented. No real file was seen.
 */

const lines = (...text: string[]) => text.join('\r\n') + '\r\n'

/** La Banque Postale: the account above the names, francs in a last column. */
export const LBP_HEAD = [
  'Numéro Compte   ;0000000X000',
  'Type         ;COMPTE',
  'Compte tenu en  ;euros',
  'Date            ;05/10/2026',
  'Solde (EUROS)   ;1000,00',
  'Solde (FRANCS)  ;6559,57',
  '',
  'Date;Libellé;Montant(EUROS);Montant(FRANCS)',
].join('\n')

export const LBP_CSV = lines(
  ...LBP_HEAD.split('\n'),
  '05/10/2026;"ACHAT CB ZZ MAGASIN 04.10.26  ";-2,44;-16,01',
  '03/10/2026;"VIREMENT DE ZZ EMPLOYEUR  ";1500,00;9839,36',
  '01/10/2026;"ACHAT CB ZZ CAFE 30.09.26  ";-3,00;-19,68',
  '01/10/2026;"ACHAT CB ZZ CAFE 30.09.26  ";-3,00;-19,68',
)

/** One account's block of a Crédit Agricole export, labels on two lines. */
function creditAgricoleTable(account: string): string[] {
  return [
    `Compte de Dépôt n° ${account};`,
    'Solde au 05/10/2026 1 234,56 €',
    '',
    'Liste des opérations du compte entre le 01/10/2026 et le 05/10/2026;',
    '',
    'Date;Libellé;Débit euros;Crédit euros;',
    '05/10/2026;"PAIEMENT PAR CARTE \nZZ MAGASIN 04/10 ";12,40;;',
    '02/10/2026;"VIREMENT EN VOTRE FAVEUR \nZZ EMPLOYEUR ";;1 500,00;',
  ]
}

export const CREDIT_AGRICOLE_CSV = lines(
  'Téléchargement du 05/10/2026;',
  '',
  ...creditAgricoleTable('00000000000'),
)

/** Two accounts in one file. */
export const CREDIT_AGRICOLE_TWO_ACCOUNTS_CSV = lines(
  'Téléchargement du 05/10/2026;',
  '',
  ...creditAgricoleTable('00000000000'),
  '',
  '',
  ...creditAgricoleTable('11111111111'),
)

export const BNP_CSV = lines(
  'Compte à vue;ZZ TITULAIRE;****0000;05/10/2026;;1 025.61',
  '05/10/2026;SDD;PRLV SEPA;ZZ FOURNISSEUR ECH/051026;-40.71',
  '03/10/2026;SCT;VIR SEPA RECU;/DE ZZ EMPLOYEUR /MOTIF SALAIRE;1500.00',
  '02/10/2026;RETRAIT;RETRAIT DAB;;-20.00',
)

/** The BNP Paribas version that names its columns under the account's line. */
export const BNP_NAMED_CSV = lines(
  'Compte de chèques;****0000;05/10/2026;;1 025,61',
  'Date operation;Libelle operation;Montant operation en euro',
  '05/10/2026;PRLV SEPA ZZ FOURNISSEUR;-40,71',
)

export const LCL_BALANCE = '05/10/2026;1034,56;;;00000 000000X'
export const LCL_ROW = '04/10/2026;-52,40;Carte;;ZZ MAGASIN 03/10'

export const LCL_CSV = lines(
  LCL_BALANCE,
  LCL_ROW,
  '03/10/2026;-780,00;Prélèvement;;PRLV SEPA ZZ AGENCE;LOYER OCTOBRE',
  '02/10/2026;1500,00;Virement;;;VIR ZZ EMPLOYEUR;;ZZ SALAIRES',
  '01/10/2026;-100,00;Chèque;1234567',
  '30/09/2026;1034,56;;;00000 000000X',
)

export const TRADE_REPUBLIC_COLUMNS = [
  'datetime',
  'date',
  'account_type',
  'category',
  'type',
  'asset_class',
  'name',
  'symbol',
  'shares',
  'price',
  'amount',
  'fee',
  'tax',
  'currency',
  'original_amount',
  'original_currency',
  'fx_rate',
  'description',
  'transaction_id',
  'counterparty_name',
  'counterparty_iban',
  'payment_reference',
  'mcc_code',
] as const

type TradeRepublicLine = Partial<
  Record<(typeof TRADE_REPUBLIC_COLUMNS)[number], string>
>

export const TRADE_REPUBLIC_HEADER = TRADE_REPUBLIC_COLUMNS.map(
  (name) => `"${name}"`,
).join(',')

/** An export of `rows`: the main account, in euros, unless a row says else. */
export function tradeRepublicCsv(rows: TradeRepublicLine[]): Buffer {
  const written = rows.map((row, i) => {
    const line: TradeRepublicLine = {
      datetime: `${row.date ?? '2026-10-01'}T10:00:00.000Z`,
      date: '2026-10-01',
      account_type: 'DEFAULT',
      category: 'CASH',
      currency: 'EUR',
      transaction_id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      ...row,
    }
    return TRADE_REPUBLIC_COLUMNS.map(
      (name) => `"${(line[name] ?? '').replaceAll('"', '""')}"`,
    ).join(',')
  })
  return Buffer.from([TRADE_REPUBLIC_HEADER, ...written].join('\n') + '\n')
}

/** An IBAN of no bank, to check it is never kept. */
export const NOBODYS_IBAN = 'ZZ0000000000000000000000000'

export const TRADE_REPUBLIC_CSV = tradeRepublicCsv([
  {
    date: '2026-10-05',
    type: 'CARD_TRANSACTION',
    name: 'ZZ Boulangerie',
    amount: '-3.200000',
    description: 'ZZ Boulangerie',
    mcc_code: '5462',
  },
  {
    date: '2026-10-04',
    category: 'TRADING',
    type: 'BUY',
    asset_class: 'FUND',
    name: 'ZZ ETF Monde',
    symbol: 'ZZ00MSCIWD03',
    shares: '1.0000000000',
    price: '122.550000',
    amount: '-122.550000',
    fee: '-1.000000',
    description: 'Buy trade ZZ00MSCIWD03',
  },
  {
    date: '2026-10-03',
    type: 'DIVIDEND',
    name: 'ZZ ETF Monde',
    symbol: 'ZZ00MSCIWD03',
    amount: '2.870000',
    tax: '-0.760000',
    description: 'Cash dividend',
  },
  {
    date: '2026-10-02',
    category: 'DELIVERY',
    type: 'FREE_RECEIPT',
    name: 'ZZ Jeton',
    shares: '0.0100000000',
    price: '10.000000',
    description: 'Free receipt',
  },
  {
    date: '2026-10-01',
    type: 'CUSTOMER_INBOUND',
    amount: '500.000000',
    description: `Incoming transfer from ZZ Personne (${NOBODYS_IBAN})`,
    counterparty_name: 'ZZ Personne',
    counterparty_iban: NOBODYS_IBAN,
  },
])
