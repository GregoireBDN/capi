import { addDays } from '#/common/calendar'
import { testerFeedbackTable } from '#/database/schema'
import type { DemoDb } from './demo-context'
import { DEMO_FEEDBACK_PICTURE } from './demo-feedback-picture'

/**
 * What a demo tester sent (#1685): one of each kind and of each state, with
 * and without a picture. Runs as the user, once they are a tester.
 */
export async function seedDemoFeedback(
  db: DemoDb,
  today: string,
): Promise<void> {
  const at = (ago: number) => new Date(`${addDays(today, -ago)}T17:20:00.000Z`)
  await db.insert(testerFeedbackTable).values([
    {
      kind: 'bug',
      text: 'La barre des courses reste grise quand je reviens du mois d’avant.',
      picture: DEMO_FEEDBACK_PICTURE,
      screen: 'budget',
      platform: 'app',
      appVersion: '0.16.0 (42)',
      device: 'iPhone 15',
      createdAt: at(1),
    },
    {
      kind: 'lost',
      text: 'Je ne sais pas quel fichier prendre chez ma banque.',
      screen: 'statements',
      platform: 'web_computer',
      device: 'Safari, 1440 × 900',
      state: 'todo',
      createdAt: at(5),
    },
    {
      kind: 'idea',
      text: 'Pouvoir ranger mes enveloppes dans l’ordre que je veux.',
      screen: 'envelopes',
      platform: 'web_phone',
      device: 'Safari, 390 × 844',
      state: 'done',
      createdAt: at(8),
      settledAt: at(2),
    },
    {
      kind: 'answer',
      text: 'mes dépenses en ligne\n\nAttendu : ce que j’achète sur internet',
      platform: 'app',
      appVersion: '0.16.0 (42)',
      device: 'iPhone 15',
      createdAt: at(3),
    },
  ])
}
