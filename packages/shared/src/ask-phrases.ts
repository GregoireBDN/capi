import type { ModuleId } from './modules'
import { formatMonth, isMonth } from './calendar'
import type { AssistantId } from './assistants'

/**
 * « Demander à l'IA » (#1059): ready phrases that open an assistant with the
 * question already typed. A phrase carries at most the page's month, never a
 * figure, a label, a name or a balance: the assistant reads those itself
 * through the Capi connector, after the owner sends the question.
 */
export type AskPhraseId =
  | 'month-review'
  | 'import'
  | 'import-pdf'
  | 'read-file'
  | 'spending'
  | 'pea'
  | 'investments'
  | 'trip'
  | 'owed'

/** The only context a phrase may carry: a month (`YYYY-MM`). */
export interface AskContext {
  month?: string
}

interface AskPhrase {
  id: AskPhraseId
  /** What the shortcut says (a few words). */
  label: string
  /** The module it needs, besides « Assistant IA ». */
  module?: ModuleId
  text: (context: AskContext) => string
}

const PHRASES: Record<AskPhraseId, AskPhrase> = {
  'month-review': {
    id: 'month-review',
    label: 'Où est parti mon argent\u00a0?',
    module: 'month-close',
    text: ({ month }) =>
      `Où est parti mon argent ${
        month && isMonth(month)
          ? `en ${formatMonth(month).toLowerCase()}`
          : 'le mois dernier'
      }\u00a0? Regarde dans Capi.`,
  },
  import: {
    id: 'import',
    label: 'Importer un relevé',
    text: () => 'Aide-moi à importer un relevé bancaire dans Capi.',
  },
  'import-pdf': {
    id: 'import-pdf',
    label: 'Lire ce relevé',
    text: () =>
      'Capi ne sait pas lire mon relevé PDF\u00a0: je te le joins, convertis-le et importe-le dans Capi.',
  },
  // A file given to the assistant (#1676): never its name.
  'read-file': {
    id: 'read-file',
    label: 'Lire ce fichier',
    text: () =>
      'Capi ne sait pas lire ce fichier, je te le joins. Si c’est un relevé, convertis-le et importe-le dans Capi. Sinon, dis-moi ce que Capi peut en faire.',
  },
  spending: {
    id: 'spending',
    label: 'Où part mon argent\u00a0?',
    text: () =>
      'Où part mon argent ce mois-ci\u00a0? Regarde mes dépenses dans Capi.',
  },
  pea: {
    id: 'pea',
    label: 'Mettre à jour mon PEA',
    module: 'pea',
    text: () => 'Mets à jour mon PEA dans Capi.',
  },
  investments: {
    id: 'investments',
    label: 'Mettre à jour mes placements',
    module: 'investments',
    text: () => 'Mets à jour mes placements dans Capi.',
  },
  trip: {
    id: 'trip',
    label: 'Budgétiser un voyage',
    module: 'envelopes',
    text: () => 'Aide-moi à budgétiser un voyage dans Capi.',
  },
  owed: {
    id: 'owed',
    label: 'Qui me doit quoi\u00a0?',
    module: 'shared-expenses',
    text: () => 'Qui me doit quoi dans Capi\u00a0?',
  },
}

/** Whether `id` names a ready question (an address's `?phrase=`). */
export const isAskPhrase = (id: string | undefined): id is AskPhraseId =>
  id !== undefined && Object.hasOwn(PHRASES, id)

export function askLabel(id: AskPhraseId): string {
  return PHRASES[id].label
}

export function askModule(id: AskPhraseId): ModuleId | undefined {
  return PHRASES[id].module
}

/** The question typed in the assistant. */
export function askText(id: AskPhraseId, context: AskContext = {}): string {
  return PHRASES[id].text(context)
}

/** One way to open an assistant with the question typed. */
export interface AskLink {
  assistant: AssistantId
  /** « Claude », « App Claude »… */
  label: string
  href: string
}

/**
 * Where each assistant opens with its prompt filled in. Claude:
 * claude.ai (`/new?q=`, the phone opens its app) and the Mac app
 * (`claude://claude.ai/new?q=`, support.claude.com « Open Claude Desktop
 * with a link »); ChatGPT: `chatgpt.com/?q=`. Gemini takes no prompt in a
 * link: the phrase is copied.
 */
export function askLinks(
  assistant: AssistantId,
  text: string,
  { mac = false }: { mac?: boolean } = {},
): AskLink[] {
  const q = encodeURIComponent(text)
  switch (assistant) {
    case 'claude':
      return [
        {
          assistant,
          label: 'Claude',
          href: `https://claude.ai/new?q=${q}`,
        },
        ...(mac
          ? [
              {
                assistant,
                label: 'App Claude',
                href: `claude://claude.ai/new?q=${q}`,
              },
            ]
          : []),
      ]
    case 'chatgpt':
      return [
        { assistant, label: 'ChatGPT', href: `https://chatgpt.com/?q=${q}` },
      ]
    case 'gemini':
      return []
  }
}

/**
 * A question of the user's own words (#1673), as it opens in an assistant:
 * told to look in Capi unless they said it.
 */
export function ownAskText(question: string): string {
  const said = question.trim()
  if (/\bcapi\b/i.test(said)) return said
  return `${said}${/[.?!…]$/.test(said) ? '' : '.'} Regarde dans Capi.`
}

/**
 * Where that question opens: the first connected assistant that takes one
 * in a link, Claude before the others; null when none is connected.
 */
export function ownAskLink(
  question: string,
  connected: readonly AssistantId[],
): AskLink | null {
  const text = ownAskText(question)
  const ways = connected.flatMap((id) => askLinks(id, text).slice(0, 1))
  return (
    ways.find(({ assistant }) => assistant === 'claude') ?? ways.at(0) ?? null
  )
}
