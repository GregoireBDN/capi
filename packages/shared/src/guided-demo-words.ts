/**
 * What is said in the guided demo's conversations (#1913): with Capi's own
 * assistant, which answers, and with an assistant linked to Capi, which
 * writes there once one agrees.
 */
export type DemoChat = 'capi' | 'budget' | 'project'

/** One bubble: mine, Capi's answer, or the assistant's words and card. */
export type DemoBubble =
  | { by: 'me'; text: string }
  | { by: 'capi'; answer: 'month-end' | 'restaurants' }
  | {
      by: 'assistant'
      text: string
      card?: 'budget' | 'trip'
      /** What it thinks of before it answers, beside the three dots. */
      thinks?: string
    }

export const DEMO_CHATS: Readonly<Record<DemoChat, readonly DemoBubble[]>> = {
  capi: [
    { by: 'me', text: 'Combien il me restera fin décembre ?' },
    { by: 'capi', answer: 'month-end' },
    { by: 'me', text: 'Mes restos sur 6 mois ?' },
    { by: 'capi', answer: 'restaurants' },
  ],
  budget: [
    {
      by: 'me',
      text: 'Je veux mettre 200 € de côté par mois. Tu me fais un budget ?',
    },
    {
      by: 'assistant',
      thinks: 'Je relis tes six derniers mois…',
      text: 'Ça passe, si tu t’en tiens à ça :',
      card: 'budget',
    },
    { by: 'me', text: 'Parfait, enregistre-le' },
    { by: 'assistant', text: 'C’est fait, ton budget est dans Capi.' },
  ],
  project: [
    {
      by: 'me',
      text: 'Réfléchis à un budget détaillé pour quatre jours à Lisbonne en juin',
    },
    {
      by: 'assistant',
      thinks: 'Avion, hôtel, pastéis de nata…',
      text: 'Compte 600 €, soit 100 € par mois :',
      card: 'trip',
    },
    { by: 'me', text: 'Ok, enregistre-le dans Capi' },
    {
      by: 'assistant',
      text: 'C’est fait : 100 € de côté par mois, et tu pars en juin.',
    },
  ],
}

/** The field one asks Capi in, and the assistant's. */
export const DEMO_FIELDS = {
  capi: 'Demander à Capi',
  assistant: 'Écris ta demande',
} as const

/**
 * The assistant of the demo: a made-up brand one smiles at (the owner,
 * 2027-01-01: « invente une fausse IA […] qui ressemble tellement à la
 * réalité que ça rend un peu comique »), never a real one's name nor logo.
 * Its cat is drawn for the demo, in a room of 36 by 36 around its middle,
 * in the ink of its page and in the page's own colour.
 */
export const DEMO_AI = {
  name: 'ChatGépéto',
  linked: 'Relié à Capi',
  /** Before anything is asked. */
  hello: 'Promis, je ne mens jamais.',
  room: 36,
  /** What is filled, then what is a line, from the back to the front. */
  fills: [
    {
      ink: true,
      path: 'M-11.8 -2.5L-12.6 -13.2Q-12.6 -15.4 -10.7 -14.3L-5.2 -10.3Q0 -11.7 5.2 -10.3L10.7 -14.3Q12.6 -15.4 12.6 -13.2L11.8 -2.5Q13.8 2 12.3 6C10.3 11.2 5.5 13.5 0 13.5S-10.3 11.2 -12.3 6Q-13.8 2 -11.8 -2.5Z',
    },
    {
      ink: false,
      path: 'M-7.9 0a2.9 3.5 0 1 0 5.8 0a2.9 3.5 0 1 0 -5.8 0ZM2.1 0a2.9 3.5 0 1 0 5.8 0a2.9 3.5 0 1 0 -5.8 0ZM-2 4.7h4L0 7.4Z',
    },
    {
      ink: true,
      path: 'M-5.55 0.3a1.15 2.5 0 1 0 2.3 0a1.15 2.5 0 1 0 -2.3 0ZM3.25 0.3a1.15 2.5 0 1 0 2.3 0a1.15 2.5 0 1 0 -2.3 0Z',
    },
  ],
  lines: [
    { ink: false, path: 'M0 7v.7M-3 8.4Q-1.3 10.2 0 8.1Q1.3 10.2 3 8.4' },
    {
      ink: true,
      path: 'M-17.3 2.2L-14.6 2.8M-17 7.3L-14.4 6.4M17.3 2.2L14.6 2.8M17 7.3L14.4 6.4',
    },
  ],
  stroke: 1.25,
  light: {
    page: '#ffffff',
    bubble: '#eeeef0',
    ink: '#111214',
    card: '#ffffff',
  },
  dark: { page: '#212121', bubble: '#323232', ink: '#f3f3f3', card: '#2b2b2b' },
} as const

/** How long a letter takes to be typed. */
export const DEMO_LETTER_MS = 20
