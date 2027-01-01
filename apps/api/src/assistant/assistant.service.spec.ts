import '#/load-env'
import { sql } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'
import { contactsTable, recurringItemsTable } from '#/database/schema'
import { assistantSpec, NOW } from './testing/with-assistant'

/** What the assistant answers: each figure is the page's service's. */
describe.skipIf(!process.env.DATABASE_URL)('AssistantService', () => {
  const withData = assistantSpec()

  it('answers a category’s spending with the figure of Opérations', async () => {
    await withData(async ({ assistant, transactions, groceries }) => {
      const reply = await assistant.ask(
        { question: 'combien j’ai dépensé en courses ce mois-ci' },
        NOW,
      )
      const { expenseCents } = await transactions.summary({
        categoryId: groceries,
        month: '2026-11',
        kind: 'expense',
      })
      expect(reply).toMatchObject({
        shape: 'figure',
        title: 'Courses',
        thing: { kind: 'category', id: groceries },
        amountCents: -expenseCents,
        caption: 'dépensés en novembre',
        note: null,
        knownUntil: '2026-11-12',
        link: {
          page: '/transactions',
          operations: { month: '2026-11', categoryId: groceries, q: null },
        },
      })
      expect(reply.amountCents).toBe(5_750)
    })
  })

  it('adds up its rows to the whole month’s figure', async () => {
    await withData(async ({ assistant, groceries }) => {
      expect(
        await assistant.ask(
          { question: 'combien j’ai dépensé ce mois-ci' },
          NOW,
        ),
      ).toMatchObject({
        title: 'Dépenses',
        amountCents: 5_750,
        rows: [{ kind: 'category', id: groceries, amountCents: 5_750 }],
      })
    })
  })

  it('follows on: other days, then another subject', async () => {
    await withData(async ({ assistant }) => {
      const first = await assistant.ask(
        { question: 'combien j’ai dépensé en courses ce mois-ci' },
        NOW,
      )
      const [followUp] = first.followUps
      expect(followUp).toBe('Et en octobre ?')
      const second = await assistant.ask(
        { question: followUp, previous: first.about ?? undefined },
        NOW,
      )
      expect(second).toMatchObject({ title: 'Courses', amountCents: 3_000 })
      const third = await assistant.ask(
        { question: 'et chez Superette', previous: second.about ?? undefined },
        NOW,
      )
      expect(third).toMatchObject({
        title: 'Superette',
        amountCents: 3_000,
        // Paid there once: its day, and no row to say it again.
        caption: 'dépensés le 4 octobre',
        rows: [],
      })
    })
  })

  it('says what it read and what it left out', async () => {
    await withData(async ({ assistant }) => {
      const ask = (question: string) => assistant.ask({ question }, NOW)
      expect(
        (await ask('mes dépenses en ligne sur mon compte en octobre')).read,
      ).toMatchObject({
        account: { said: 'mon compte' },
        period: { said: 'en octobre' },
        unused: ['en ligne'],
      })
      expect((await ask('mes dépenses')).read).toEqual({
        account: null,
        period: null,
        unused: [],
        unknown: null,
      })
    })
  })

  it('answers the same question on other days and another account', async () => {
    await withData(async ({ assistant, accountId }) => {
      const question = 'combien j’ai dépensé en courses en novembre'
      const october = {
        from: '2026-10-01',
        to: '2026-10-31',
        unit: 'month' as const,
      }
      const changed = await assistant.ask(
        {
          question,
          instead: {
            period: october,
            account: { accountId, accountType: null },
          },
        },
        NOW,
      )
      expect(changed).toMatchObject({
        title: 'Courses, Compte Démo',
        amountCents: 3_000,
        caption: 'dépensés en octobre',
        // « Et chez Superette ? » goes on from what it was changed to.
        about: { period: october, accountId },
        read: { period: { said: 'en novembre' } },
      })
      expect(
        await assistant.ask(
          {
            question,
            instead: { account: { accountId: null, accountType: 'savings' } },
          },
          NOW,
        ),
      ).toMatchObject({ about: { accountType: 'savings' } })
    })
  })

  it('answers a year’s budget with a month it knows', async () => {
    await withData(async ({ assistant }) => {
      expect(
        await assistant.ask({ question: 'mon budget cette année' }, NOW),
      ).toMatchObject({ caption: 'restants en novembre' })
    })
  })

  it('never gives the whole total for a shop it does not find', async () => {
    await withData(async ({ assistant }) => {
      const reply = await assistant.ask(
        { question: 'combien j’ai dépensé chez Introuvable ce mois-ci' },
        NOW,
      )
      expect(reply).toMatchObject({
        shape: 'text',
        title: 'Rien en novembre pour « Introuvable ».',
        amountCents: null,
        followUps: ['Combien j’ai dépensé en novembre ?'],
      })
    })
  })

  it('says the amount it did not find, and the page none named', async () => {
    await withData(async ({ assistant }) => {
      const title = async (question: string) =>
        (await assistant.ask({ question }, NOW)).title
      expect(await title('je comprends pas ce débit de 60 euros')).toBe(
        'Rien à 60\u00a0€.',
      )
      expect(await title('comment j’ajoute un compte')).toBe('Patrimoine')
      expect(await title('où je change la langue')).toBe('Réglages')
      expect(await title('comment j’invite un ami')).toBe(
        'Les invitations se font depuis l’administration.',
      )
    })
  })

  it('answers what is left with the figures of Budget', async () => {
    await withData(async ({ assistant, budgets }) => {
      const { items, totals } = await budgets.month('2026-11', undefined, NOW)
      expect(
        await assistant.ask(
          { question: 'il reste combien pour les courses' },
          NOW,
        ),
      ).toMatchObject({
        amountCents: items[0].remainingCents,
        caption: 'restants en novembre',
        gauge: { usedCents: 5_750, totalCents: 10_000 },
      })
      expect(
        await assistant.ask(
          { question: 'Que reste-t-il dans mon budget ?' },
          NOW,
        ),
      ).toMatchObject({ title: 'Budget', amountCents: totals.remainingCents })
    })
  })

  it('answers balances and worth with the figures of the dashboard', async () => {
    await withData(async ({ assistant, dashboard }) => {
      const { netWorth } = await dashboard.overview(undefined, { now: NOW })
      const ask = (question: string) => assistant.ask({ question }, NOW)
      expect(await ask('combien j’ai sur mes comptes')).toMatchObject({
        amountCents: netWorth.cashCents,
        rows: [{ kind: 'account', name: 'Compte Démo' }],
      })
      expect(await ask('mon patrimoine')).toMatchObject({
        amountCents: netWorth.totalCents,
      })
    })
  })

  it('answers what a person owes with the figure of their page', async () => {
    await withData(async ({ assistant, groceries, owed, tx }) => {
      const [{ id }] = await tx
        .insert(contactsTable)
        .values({ name: 'Camille Test' })
        .returning({ id: contactsTable.id })
      const ask = () =>
        assistant.ask({ question: 'combien me doit Camille' }, NOW)
      expect(await ask()).toMatchObject({
        shape: 'text',
        title: 'Tout est réglé avec Camille Test.',
      })
      await owed.createDebt({
        contactId: id,
        billCents: 2_000,
        partCents: 2_000,
        categoryId: groceries,
        bookingDate: '2026-11-10',
      })
      const { iOwe } = await owed.summary(NOW)
      expect(await ask()).toMatchObject({
        shape: 'figure',
        amountCents: iOwe.totalCents,
        caption: 'à lui rendre',
      })
    })
  })

  it('lists the operations it finds', async () => {
    await withData(async ({ assistant }) => {
      const reply = await assistant.ask({ question: 'cherche superette' }, NOW)
      expect(reply).toMatchObject({ caption: '2 opérations' })
      expect(reply.rows.map(({ date }) => date)).toEqual([
        '2026-11-05',
        '2026-10-04',
      ])
    })
  })

  it('offers choices when lost, then answers the one picked', async () => {
    await withData(async ({ assistant }) => {
      const question = 'regarde ça'
      const lost = await assistant.ask({ question }, NOW)
      expect(lost).toMatchObject({
        shape: 'choices',
        amountCents: null,
        about: null,
      })
      expect(lost.choices.length).toBeGreaterThan(1)
      // What is none of them goes to the user's own Claude (#1673).
      expect(lost.choices.at(-1)).toEqual({
        intent: 'ask_claude',
        label: 'Demander à Claude',
      })
      expect(
        await assistant.ask({ question, intent: 'spending' }, NOW),
      ).toMatchObject({ title: 'Dépenses', choices: [] })
    })
  })

  it('hands over to Claude what it cannot answer, unless switched off', async () => {
    await withData(async ({ assistant, tx }) => {
      const asked = { question: 'et alors' }
      expect(await assistant.ask(asked, NOW)).toMatchObject({
        shape: 'choices',
        title: 'Je n’ai pas compris.',
        choices: [{ intent: 'ask_claude', label: 'Demander à Claude' }],
      })
      expect(
        await assistant.ask({ ...asked, intent: 'ask_claude' }, NOW),
      ).toMatchObject({
        shape: 'claude',
        title: 'Ça, c’est pour une IA comme Claude.',
        amountCents: null,
        link: { page: '/assistants' },
        choices: [],
      })
      await tx.execute(sql`
        update user_modules set enabled = false where module = 'assistant'`)
      expect(await assistant.ask(asked, NOW)).toMatchObject({
        shape: 'text',
        choices: [],
      })
    })
  })

  it('follows on to one subscription by its name', async () => {
    await withData(async ({ assistant, tx, accountId }) => {
      await tx.insert(recurringItemsTable).values(
        ['Musique Test', 'Films Test'].map((name, at) => ({
          accountId,
          merchantKey: name.toUpperCase(),
          direction: 'debit' as const,
          name,
          status: 'confirmed' as const,
          isFixedCost: true,
          isSubscription: true,
          cadence: 'monthly' as const,
          amountType: 'fixed' as const,
          typicalAmountCents: 1_000 + at * 500,
          confidence: 1,
          lastSeenDate: '2026-11-03',
        })),
      )
      const all = await assistant.ask(
        { question: 'Combien coûtent mes abonnements ?' },
        NOW,
      )
      expect(all).toMatchObject({ amountCents: 2_500 })
      expect(
        await assistant.ask(
          { question: 'et Musique Test ?', previous: all.about ?? undefined },
          NOW,
        ),
      ).toMatchObject({ title: 'Musique Test', amountCents: 1_000 })
    })
  })

  it('knows nothing of what is closed to the account', async () => {
    vi.stubEnv('EARLY_MODULES_USER_EMAIL', 'someone-else@capi.test')
    await withData(async ({ assistant }) => {
      for (const question of ['mes cryptos', 'combien vaut mon PEA'])
        expect(await assistant.ask({ question }, NOW), question).toMatchObject({
          title: 'Capi ne suit pas encore ça.',
          amountCents: null,
          link: null,
        })
    })
    vi.unstubAllEnvs()
  })

  it('says a module is switched off, and shows no figure of it', async () => {
    await withData(async ({ assistant, tx }) => {
      await tx.execute(sql`
        update user_modules set enabled = false where module = 'subscriptions'`)
      expect(
        await assistant.ask({ question: 'mes abonnements' }, NOW),
      ).toMatchObject({
        shape: 'text',
        title: '« Abonnements » n’est pas affiché.',
        amountCents: null,
        rows: [],
        link: { page: '/settings/modules' },
      })
    })
  })
})
