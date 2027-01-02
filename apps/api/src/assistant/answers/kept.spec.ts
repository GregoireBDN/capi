import '#/load-env'
import { describe, expect, it } from 'vitest'
import { contactsTable, documentsTable } from '#/database/schema'
import { readyDocuments } from '../testing/ready-documents'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** What Capi keeps beside the money (#1713): each figure is its page's. */
describe.skipIf(!process.env.DATABASE_URL)('payslips, trips, papers', () => {
  const withData = assistantSpec()
  type Fixture = Parameters<Parameters<typeof withData>[0]>[0]

  const asking =
    ({ assistant }: Fixture) =>
    (question: string) =>
      assistant.ask({ question }, NOW)

  /** A made-up payslip; the net grows with the month. */
  const payslip = ({ payslips }: Fixture, month: number) =>
    payslips.create({
      payMonth: `2026-${month}`,
      employer: 'Employeur Fictif SAS',
      grossCents: 300_000,
      netBeforeTaxCents: 215_000 + month,
      incomeTaxCents: 15_000,
      netPaidCents: 200_000 + month,
      netTaxableCents: 225_000,
      paidOn: `2026-${month}-20`,
    })

  it('reads a payslip’s own figures', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(await ask('mon dernier bulletin de paie')).toMatchObject({
        shape: 'text',
        title: 'Pas encore de fiche de paie.',
      })
      await payslip(f, 10)
      const { id } = await payslip(f, 11)
      expect(
        await ask('mon salaire net sur le bulletin de novembre'),
      ).toMatchObject({
        title: 'Fiche de paie de novembre',
        thing: { kind: 'payslip', id },
        amountCents: 200_011,
        caption: 'net, versé le 20 novembre',
        link: { page: '/salary', period: '2026-11' },
      })
      expect(await ask('mon salaire brut en octobre')).toMatchObject({
        title: 'Fiche de paie d’octobre',
        amountCents: 300_000,
        caption: 'brut',
      })
      expect(
        await ask('combien d’impôt à la source cette année'),
      ).toMatchObject({
        amountCents: 30_000,
        caption: 'd’impôt retenu en 2026, 2 fiches',
      })
      // 150 € withheld of 2 250 €.
      expect(await ask('quel est mon taux d’imposition')).toMatchObject({
        words: expect.stringMatching(/^6,7\s%$/) as string,
        amountCents: null,
      })
      expect(await ask('combien de fiches de paie j’ai')).toMatchObject({
        words: '2 fiches',
      })
      expect(await ask('ma fiche de paie de mars')).toMatchObject({
        title: 'Pas de fiche de paie en mars.',
      })
    })
  })

  it('counts the km of a month, each one’s as on their page', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(await ask('combien de km ce mois')).toMatchObject({
        shape: 'text',
        title: 'Pas encore de trajet partagé.',
      })
      const [contact] = await f.tx
        .insert(contactsTable)
        .values({ name: 'Camille Fictive' })
        .returning({ id: contactsTable.id })
      const share = await f.fuel.create(
        {
          contactId: contact.id,
          categoryIds: [f.groceries],
          mode: 'own_car',
          startsIn: '2026-11',
        },
        NOW,
      )
      const [mine, hers] = await Promise.all(
        [
          { name: 'Scénic', driver: 'me' as const, costPerKm: 100 },
          { name: 'Clio', driver: 'contact' as const, costPerKm: 50 },
        ].map((car) => f.fuel.addCar(share.id, car)),
      )
      await f.fuel.addTrip(
        share.id,
        { carId: hers.id, tripOn: '2026-11-10', km: 120 },
        NOW,
      )
      await f.fuel.addTrip(
        share.id,
        { carId: mine.id, tripOn: '2026-11-12', km: 30 },
        NOW,
      )
      const [{ contactCents }] = await f.fuel.months(share.id, NOW)
      expect(await ask('combien de km ce mois')).toMatchObject({
        title: 'Avec Camille Fictive',
        words: '150 km',
        caption: 'en novembre, pour l’instant',
        rows: [
          { name: 'Camille Fictive, 30 km', amountCents: contactCents },
          { name: 'Vous, 120 km' },
        ],
        link: { page: `/owed/${contact.id}`, period: '2026-11' },
      })
      expect(await ask('combien Camille me doit pour l’essence')).toMatchObject(
        { amountCents: Math.abs(contactCents) },
      )
    })
  })

  it('adds up the dividends of the compte-titres alone', async () => {
    await withData(async (f) => {
      const ask = asking(f)
      expect(await ask('mes dividendes de l’année')).toMatchObject({
        title: 'Les dividendes se notent sur un PEA ou un compte-titres.',
      })
      const { id } = await f.accounts.create({
        name: 'Titres Démo',
        type: 'securities',
      })
      for (const [paidOn, amountCents] of [
        ['2025-12-01', 900],
        ['2026-08-08', 1_200],
        ['2026-11-08', 1_500],
      ] as const)
        await f.dividends.create(id, { paidOn, amountCents }, NOW)
      const { dividends } = await f.dividends.list(id, NOW)
      expect(await ask('mes dividendes de l’année')).toMatchObject({
        amountCents: 2_700,
        caption: 'reçus en 2026',
        rows: [{ kind: 'dividend', id: dividends[0].id }, {}],
        link: { page: `/accounts/${id}` },
      })
      expect(await ask('mes prochains dividendes')).toMatchObject({
        title: 'Le prochain dividende n’est pas encore connu.',
        amountCents: null,
      })
      expect(await ask('mon dernier dividende')).toMatchObject({
        amountCents: 1_500,
        caption: 'de dividende le 8 novembre',
      })
    })
  })

  it('finds a paper by its name, the vault open only', async () => {
    await withData(async (f) => {
      const { row, read } = readyDocuments([
        { title: 'Facture Énergie Test octobre' },
        { title: 'Facture Énergie Test novembre' },
        { title: 'Contrat de location' },
        {
          title: 'Relevé fictif',
          kind: 'bank_statement',
          periodStart: '2026-10-01',
          periodEnd: '2026-10-31',
        },
      ])
      const { assistant } = f
      expect(
        await assistant.ask({ question: 'mes documents' }, NOW, read),
      ).toMatchObject({ title: 'Pas encore de document.' })
      await f.tx.insert(documentsTable).values(row)
      const open = (question: string) => assistant.ask({ question }, NOW, read)
      expect(await open('où est mon contrat de location')).toMatchObject({
        caption: '1 document',
        rows: [{ kind: 'document', name: 'Contrat de location' }],
      })
      const both = await open('retrouve ma facture énergie')
      expect(both.rows).toHaveLength(2)
      expect(await open('retrouve ma facture énergie d’octobre')).toMatchObject(
        { rows: [{ name: 'Facture Énergie Test octobre' }] },
      )
      expect(await open('mes relevés en pdf')).toMatchObject({
        title: 'Relevés',
        rows: [{ name: 'Relevé fictif', date: '2026-10-31' }],
      })
      expect(await open('où est mon attestation Zèbre')).toMatchObject({
        shape: 'text',
        rows: [],
        followUps: ['Cherche « Zèbre » dans mes opérations'],
      })
      // Closed: nothing but how many.
      expect(await asking(f)('mes documents')).toMatchObject({
        title: 'Ouvrez le coffre, puis redemandez-moi.',
        rows: [],
        link: { page: '/documents' },
      })
      expect(await asking(f)('combien de documents j’ai')).toMatchObject({
        words: '1 document',
      })
    })
  })
})
