import { makePdf, type PdfTextPiece } from '#/imports/testing/make-pdf'

/**
 * A synthetic payslip PDF (#792) in the « bulletin clarifié » layout read by
 * `payslip-pdf.parser.ts`: hidden index line, title, employer block,
 * contributions, the net lines, the « Mensuel / Annuel » table and the
 * payment line, at the real layout's positions, with a made-up employer,
 * employee and amounts. Never copy a real payslip.
 */

export interface PayslipFixture {
  /** `MM-YYYY` in the index line. */
  month: string
  /** « Période : … ». */
  period: string
  employer: string
  gross: string
  netBeforeTax: string
  taxBase: string
  taxRate: string
  tax: string
  netPaid: string
  /** Printed again in the footer; the net paid by default. */
  netPaidFooter?: string
  netTaxable: string
  /** `dd/mm/yyyy`. */
  paidOn: string
  /** Each word its own piece, as some PDFs of the layout print them. */
  splitWords?: boolean
  /** Leave a line out, to break the file on purpose. */
  without?:
    | 'gross'
    | 'net paid'
    | 'net taxable'
    | 'paid on'
    | 'index'
    | 'table header'
  /** More documents after the payslip (« solde de tout compte »…). */
  extraPages?: 'solde' | 'second payslip'
}

export const PAYSLIP_FIXTURE: PayslipFixture = {
  month: '03-2026',
  period: 'Mars 2026',
  employer: 'ACME CONSEIL',
  gross: '3 210.45',
  netBeforeTax: '2 425.81',
  taxBase: '2 601.33',
  taxRate: '4.5000',
  tax: '112.41',
  netPaid: '2 313.40',
  netTaxable: '2 601.33',
  paidOn: '31/03/2026',
}

/** Rough Helvetica advance at 7pt, enough for word positions. */
const CHAR = 5

export function makePayslipPdf(
  overrides: Partial<PayslipFixture> = {},
): Buffer {
  const f = { ...PAYSLIP_FIXTURE, ...overrides }
  const pages = [payslipPage(f)]
  if (f.extraPages === 'solde') pages.push(soldePage(f))
  if (f.extraPages === 'second payslip') {
    pages.push(payslipPage({ ...f, month: '04-2026', period: 'Avril 2026' }))
  }
  return makePdf(pages)
}

function payslipPage(f: PayslipFixture): PdfTextPiece[] {
  const pieces: PdfTextPiece[] = []
  const put = (x: number, y: number, ...cells: [number, string][]) => {
    if (cells.length === 0) return
    for (const [dx, text] of cells) {
      const at = x + dx
      if (!f.splitWords) {
        pieces.push({ x: at, y, text, size: 7 })
        continue
      }
      for (const match of text.matchAll(/\S+/g)) {
        pieces.push({ x: at + match.index * CHAR, y, text: match[0], size: 7 })
      }
    }
  }
  if (f.without !== 'index') {
    put(230, 24, [
      0,
      `999999##BULLETIN##${f.month}##ZZ0001##DUPONT##Camille##00000000000000`,
    ])
  }
  put(540, 31, [0, '999999'])
  put(331, 38, [0, 'BULLETIN DE SALAIRE'])
  put(331, 53, [0, 'Période :'], [34, f.period])
  put(18, 96, [0, f.employer])
  put(18, 103, [0, '1 rue des Exemples'])
  put(18, 111, [0, '00000 VILLE'])
  put(
    18,
    128,
    [0, 'Siret :'],
    [21, '00000000000000'],
    [88, 'Code Naf :'],
    [125, '0000Z'],
  )
  put(301, 142, [0, 'Madame Camille DUPONT'])
  put(68, 146, [0, 'Matricule :'], [39, 'ZZ0001'])
  if (f.without !== 'table header')
    put(
      99,
      246,
      [0, 'Eléments de paie'],
      [166, 'Base'],
      [211, 'Taux'],
      [249, 'A déduire'],
      [303, 'A payer'],
      [372, 'Charges patronales'],
    )
  put(49, 267, [0, 'Salaire de base'], [362, '3 210.45'])
  if (f.without !== 'gross') put(49, 286, [0, 'Salaire brut'], [362, f.gross])
  put(49, 306, [0, 'Santé'])
  put(
    49,
    315,
    [0, 'Sécurité Sociale - Mal. Mat. Inval. Décès'],
    [412, '3 210.45'],
    [458, '13.0000'],
    [498, '417.36'],
  )
  put(49, 334, [0, 'Complémentaire - Santé'], [321, '30.00'], [502, '30.00'])
  put(16, 340, [0, 'Code de sécurité : 0000'])
  put(49, 353, [0, 'Retraite'])
  put(
    49,
    363,
    [0, 'Sécurité Sociale plafonnée'],
    [217, '3 210.45'],
    [267, '6.9000'],
    [317, '221.52'],
    [412, '3 210.45'],
    [462, '8.5500'],
    [498, '274.49'],
  )
  put(
    49,
    382,
    [0, 'Complémentaire Tranche 1'],
    [217, '3 210.45'],
    [267, '4.0100'],
    [317, '128.74'],
    [412, '3 210.45'],
    [462, '6.0100'],
    [498, '192.95'],
  )
  put(49, 401, [0, 'Assurance chômage'])
  put(
    49,
    420,
    [0, 'APEC'],
    [217, '3 210.45'],
    [267, '0.0240'],
    [325, '0.77'],
    [412, '3 210.45'],
    [462, '0.0360'],
    [506, '1.16'],
  )
  put(49, 448, [0, 'Autres contributions dues par l employeur'])
  put(
    49,
    477,
    [0, 'CSG déduct. de l impôt sur le revenu'],
    [217, '3 233.10'],
    [267, '6.8000'],
    [317, '219.85'],
  )
  put(
    49,
    487,
    [0, 'CSG/CRDS non déduct. de l impôt sur le revenu'],
    [217, '3 233.10'],
    [267, '2.9000'],
    [321, '93.76'],
  )
  put(49, 496, [0, 'Exonérations de cotisations employeur'], [493, '- 123.45'])
  put(
    49,
    515,
    [0, 'Total des cotisations et contributions'],
    [317, '694.64'],
    [498, '792.51'],
  )
  put(
    49,
    525,
    [0, 'Titres-restaurant'],
    [227, '18.00'],
    [267, '5.0000'],
    [321, '90.00'],
    [422, '18.00'],
    [462, '5.0000'],
    [502, '90.00'],
  )
  put(49, 544, [0, 'Réintégration fiscale'], [227, '30.00'])
  put(49, 553, [0, 'Montant net social'], [217, f.netBeforeTax])
  put(
    49,
    572,
    [0, 'Net à payer avant impôt sur le revenu'],
    [351, f.netBeforeTax],
  )
  put(
    49,
    582,
    [0, 'Impôt sur le revenu prélevé à la source - PAS'],
    [217, f.taxBase],
    [262, `- ${f.taxRate}`],
    [321, f.tax],
  )
  put(113, 591, [0, 'Taux non personnalisé'])
  put(49, 601, [0, 'Impôt sur le revenu : cumul PAS annuel'], [227, '337.23'])
  if (f.without !== 'net paid') put(49, 610, [0, 'Net payé'], [362, f.netPaid])
  put(
    68,
    741,
    [0, 'Jours'],
    [117, 'Brut'],
    [161, 'Plafond S.S.'],
    [215, 'Net imposable'],
    [273, 'Ch. patronales'],
    [334, 'Coût Global'],
    [394, 'Total versé'],
    [451, 'Allègements'],
  )
  if (f.without !== 'net taxable') {
    put(
      17,
      753,
      [0, 'Mensuel'],
      [68, '20.00'],
      [174, f.gross],
      [231, '4 005.00'],
      [289, f.netTaxable],
      [353, '882.51'],
      [405, '4 092.96'],
      [462, '4 002.96'],
      [510, '- 123.45'],
    )
  }
  put(
    19,
    765,
    [0, 'Annuel'],
    [66, '60.00'],
    [170, '9 631.35'],
    [227, '12 015.00'],
    [285, '7 803.99'],
    [347, '3 060.00'],
    [401, '12 691.35'],
    [458, '12 691.35'],
    [507, '- 370.35'],
  )
  put(422, 795, [0, `Net payé : ${f.netPaidFooter ?? f.netPaid} euros`])
  if (f.without !== 'paid on') {
    put(
      20,
      812,
      [0, 'Solde'],
      [127, '2.08'],
      [405, `Paiement le ${f.paidOn} par Virement`],
    )
  }
  put(19, 822, [
    0,
    'Dans votre intérêt, conservez ce bulletin de paie sans limitation de durée.',
  ])
  return pieces
}

function soldePage(f: PayslipFixture): PdfTextPiece[] {
  return [
    {
      x: 230,
      y: 31,
      text: `999999##SOLDECPT##${f.month}##ZZ0001##DUPONT##Camille##00000000000000`,
      size: 7,
    },
    { x: 18, y: 96, text: f.employer, size: 7 },
    { x: 18, y: 140, text: 'Reçu pour solde de tout compte', size: 9 },
    { x: 18, y: 160, text: 'Net payé : 9 999.99 euros', size: 7 },
  ]
}
