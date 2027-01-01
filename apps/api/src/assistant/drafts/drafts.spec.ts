import '#/load-env'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { balanceSnapshotsTable } from '#/database/schema'
import type { AssistantService } from '../assistant.service'
import { assistantSpec, NOW } from '../testing/with-assistant'

/** Says one thing after the other, each with the draft it got back. */
async function say(assistant: AssistantService, ...messages: string[]) {
  let reply = await assistant.ask({ question: messages[0] }, NOW)
  for (const question of messages.slice(1))
    reply = await assistant.ask(
      {
        question,
        previous: reply.about ?? undefined,
        draft: reply.draft ?? undefined,
      },
      NOW,
    )
  return reply
}

describe.skipIf(!process.env.DATABASE_URL)('A budget, prepared', () => {
  const withData = assistantSpec()

  it('is ready at once when all is said, to the cent', async () => {
    await withData(async ({ assistant, budgets, groceries }) => {
      const reply = await say(assistant, 'mets mon budget courses à 350,55 €')
      expect(reply.prepared).toMatchObject({
        kind: 'budget',
        name: 'Courses',
        categoryId: groceries,
        amountCents: 35_055,
        beforeCents: 10_000,
        from: '2026-11',
      })
      // Nothing is written: the user saves it.
      const { items } = await budgets.month('2026-11', undefined, NOW)
      expect(items[0].targetCents).toBe(10_000)
    })
  })

  it('asks for the amount, with what there is today', async () => {
    await withData(async ({ assistant, groceries }) => {
      const first = await say(assistant, 'fais-moi un budget pour les courses')
      expect(first).toMatchObject({
        title: 'Combien par mois pour Courses ?',
        prepared: null,
        draft: { kind: 'budget', categoryId: groceries, asks: 'amount' },
        rows: [{ name: 'Aujourd’hui', amountCents: 10_000 }, {}],
        followUps: ['Comme d’habitude'],
      })
      const usual = await say(
        assistant,
        'fais-moi un budget pour les courses',
        'Comme d’habitude',
      )
      expect(usual.prepared?.amountCents).toBe(first.rows[1].amountCents)
    })
  })

  it('asks for the category, then the amount', async () => {
    await withData(async ({ assistant, groceries }) => {
      expect((await say(assistant, 'un budget')).title).toBe(
        'Pour quelle catégorie ?',
      )
      const reply = await say(assistant, 'un budget', 'courses', '2000')
      expect(reply.prepared).toMatchObject({
        categoryId: groceries,
        amountCents: 200_000,
      })
    })
  })

  it.each([
    ['baisse mon budget courses de 20 €', 8_000],
    ['augmente le budget courses de 20 €', 12_000],
    ['baisse mon budget courses à 80 €', 8_000],
    ['limite mon budget courses à 1200 € par an', 10_000],
  ])('%s', async (question, amountCents) => {
    await withData(async ({ assistant }) => {
      const { prepared } = await say(assistant, question)
      expect(prepared?.amountCents).toBe(amountCents)
    })
  })

  it('is corrected by what is said next, or starts later', async () => {
    await withData(async ({ assistant }) => {
      const first = 'mets mon budget courses à 350 €'
      const other = await say(assistant, first, 'plutôt 400')
      expect(other.prepared?.amountCents).toBe(40_000)
      const later = await say(assistant, first, 'à partir de mars')
      expect(later.prepared).toMatchObject({
        amountCents: 35_000,
        from: '2027-03',
      })
    })
  })

  it('never ends one', async () => {
    await withData(async ({ assistant }) => {
      expect(await say(assistant, 'supprime mon budget courses')).toMatchObject(
        { prepared: null, draft: null },
      )
      expect(await say(assistant, 'enlève le budget courses')).toMatchObject({
        prepared: null,
        draft: null,
        link: { page: '/budget' },
      })
    })
  })

  it('is left for another question, or dropped', async () => {
    await withData(async ({ assistant }) => {
      const other = await say(
        assistant,
        'fais-moi un budget pour les courses',
        'combien j’ai dépensé en courses ce mois-ci',
      )
      expect(other).toMatchObject({ shape: 'figure', draft: null })
      const dropped = await say(
        assistant,
        'fais-moi un budget pour les courses',
        'non laisse tomber',
      )
      expect(dropped).toMatchObject({
        title: 'D’accord, rien n’est enregistré.',
        draft: null,
        prepared: null,
      })
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('An envelope, prepared', () => {
  const withData = assistantSpec()

  it('is ready at once when all is said', async () => {
    await withData(async ({ assistant, envelopes }) => {
      const reply = await say(
        assistant,
        'crée une enveloppe Lisbonne de 800 € pour juin',
      )
      expect(reply.prepared).toMatchObject({
        kind: 'envelope',
        name: 'Lisbonne',
        icon: 'plane',
        amountCents: 80_000,
        dueDate: '2027-06-30',
        monthlyCents: 10_000,
      })
      expect(await envelopes.list({}, { now: NOW })).toEqual([])
    })
  })

  it('asks one thing at a time', async () => {
    await withData(async ({ assistant }) => {
      const said = ['crée une enveloppe', 'un vélo', '600 €', 'dans un an']
      const titles = []
      for (const count of [1, 2, 3])
        titles.push((await say(assistant, ...said.slice(0, count))).title)
      expect(titles).toEqual([
        'Une enveloppe pour quoi ?',
        'Combien au total ?',
        'Pour quand ?',
      ])
      expect((await say(assistant, ...said)).prepared).toMatchObject({
        name: 'Vélo',
        amountCents: 60_000,
        dueDate: '2027-11-21',
      })
    })
  })

  it('has no target, or no day, when they are not known', async () => {
    await withData(async ({ assistant }) => {
      const first = 'crée une enveloppe vélo'
      expect(
        (await say(assistant, first, 'Je ne sais pas')).prepared,
      ).toMatchObject({ amountCents: null, dueDate: null, monthlyCents: null })
      expect(
        (await say(assistant, first, '600', 'Pas de date')).prepared,
      ).toMatchObject({ amountCents: 60_000, dueDate: null })
    })
  })

  it('makes a total of so much a month, by its day', async () => {
    await withData(async ({ assistant }) => {
      const first = 'crée une enveloppe vélo de 100 € par mois'
      expect((await say(assistant, first, 'pour juin')).prepared).toMatchObject(
        { amountCents: 80_000, monthlyCents: 10_000 },
      )
      expect((await say(assistant, first, 'pas de date')).title).toBe(
        'Combien au total ?',
      )
    })
  })

  it('reads a wish, and a budget for a trip', async () => {
    await withData(async ({ assistant }) => {
      for (const [question, name] of [
        ['je veux partir au Japon l’été prochain avec 2000 euros', 'Japon'],
        ['fais-moi un budget de 2000 euros pour Lisbonne cet été', 'Lisbonne'],
      ])
        expect((await say(assistant, question)).prepared).toMatchObject({
          kind: 'envelope',
          name,
          amountCents: 200_000,
          dueDate: '2027-08-31',
        })
    })
  })

  it('is not offered while « Enveloppes » is switched off', async () => {
    await withData(async ({ tx, assistant }) => {
      await tx.execute(sql`
        update user_modules set enabled = false where module = 'envelopes'`)
      for (const question of [
        'crée une enveloppe Lisbonne de 800 € pour juin',
        'un budget de 800 € pour Lisbonne',
      ])
        expect(await say(assistant, question)).toMatchObject({
          prepared: null,
          draft: null,
          link: { page: '/settings/modules' },
        })
    })
  })

  it('is corrected by what is said next', async () => {
    await withData(async ({ assistant }) => {
      const first = 'crée une enveloppe Lisbonne de 800 € pour juin'
      expect(
        (await say(assistant, first, 'appelle-la Portugal')).prepared?.name,
      ).toBe('Portugal')
      expect(
        (await say(assistant, first, 'plutôt 900 € pour juillet')).prepared,
      ).toMatchObject({ amountCents: 90_000, dueDate: '2027-07-31' })
    })
  })

  it('says it when the name is taken', async () => {
    await withData(async ({ assistant, envelopes }) => {
      const id = await envelopes.create({ name: 'Vélo' })
      expect(await say(assistant, 'crée une enveloppe velo')).toMatchObject({
        title: 'L’enveloppe Vélo existe déjà.',
        link: { page: `/envelopes/${id}` },
        prepared: null,
      })
    })
  })
})

describe.skipIf(!process.env.DATABASE_URL)('Money put aside, prepared', () => {
  const withData = assistantSpec()

  it('is taken where there is some, never more', async () => {
    await withData(async ({ tx, assistant, envelopes, accountId }) => {
      await tx.insert(balanceSnapshotsTable).values({
        accountId,
        date: '2026-11-21',
        valueCents: 50_000,
      })
      const id = await envelopes.create({ name: 'Vélo' })
      const reply = await say(assistant, 'mets 100 € dans vélo')
      expect(reply.prepared).toMatchObject({
        kind: 'top_up',
        name: 'Vélo',
        envelopeId: id,
        accountId,
        accountName: 'Compte Démo',
        amountCents: 10_000,
      })
      expect(await say(assistant, 'mets 900 € dans vélo')).toMatchObject({
        title: 'Il n’y a pas assez. Combien ?',
        rows: [{ name: 'Disponible', amountCents: 50_000 }],
        prepared: null,
        draft: { asks: 'amount' },
      })
      expect(
        await say(assistant, 'retire 50 € de l’enveloppe vélo'),
      ).toMatchObject({ prepared: null, link: { page: `/envelopes/${id}` } })
    })
  })

  it('says it when no account has any', async () => {
    await withData(async ({ assistant, envelopes }) => {
      await envelopes.create({ name: 'Vélo' })
      expect(await say(assistant, 'mets 100 € dans vélo')).toMatchObject({
        title: 'Aucun compte n’a d’argent disponible.',
        prepared: null,
      })
    })
  })
})
