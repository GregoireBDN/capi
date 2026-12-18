import type { ModuleId } from '@capi/shared/modules'
import { formatMonth, isMonth } from '#/lib/calendar'
import type { AssistantId } from './assistants'

/**
 * « Demander à l'IA » (#1059): ready phrases that open an assistant with the
 * question already typed. A phrase carries at most the page's month, never a
 * figure, a label, a name or a balance: the assistant reads those itself
 * through the Capi connector, after the owner sends the question.
 */
export type AskPhraseId =
  | 'month-review'
  | 'month-save'
  | 'month-change'
  | 'import'
  | 'import-pdf'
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
    label: 'Bilan du mois',
    module: 'month-close',
    text: ({ month }) =>
      month && isMonth(month)
        ? `Fais le bilan de ${formatMonth(month).toLowerCase()} avec Capi.`
        : 'Fais le bilan du mois dernier avec Capi.',
  },
  // Bilan's ready questions (owner's « C · Pleine largeur », 2026-12-18).
  'month-save': {
    id: 'month-save',
    label: 'Où économiser\u00a0?',
    module: 'month-close',
    text: ({ month }) =>
      month && isMonth(month)
        ? `Où puis-je économiser d’après mes dépenses de ${formatMonth(month).toLowerCase()} dans Capi\u00a0?`
        : 'Où puis-je économiser d’après mes dépenses du mois dernier dans Capi\u00a0?',
  },
  'month-change': {
    id: 'month-change',
    label: 'Qu’est-ce qui a changé\u00a0?',
    module: 'month-close',
    text: ({ month }) =>
      month && isMonth(month)
        ? `Qu’est-ce qui a changé en ${formatMonth(month).toLowerCase()} par rapport au mois d’avant\u00a0? Regarde dans Capi.`
        : 'Qu’est-ce qui a changé le mois dernier par rapport au mois d’avant\u00a0? Regarde dans Capi.',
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

/** The shortcuts of the Assistants page, in order. */
export const PAGE_PHRASES: readonly AskPhraseId[] = [
  'month-review',
  'import',
  'spending',
  'pea',
  'trip',
  'owed',
]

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

/** A Mac with a mouse (the Claude app's link), not an iPad. */
export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints === 0
}
