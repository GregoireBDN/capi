import type { RecurringItemDto } from '#/api/types.gen'
import { brandForName, wordsOf } from './brand-match'

type Kind = NonNullable<RecurringItemDto['subscriptionKind']>

/**
 * Well-known subscriptions and words, by kind (#1226): a small local list,
 * never an outside service. Brand slugs are those of the bundled logos
 * (`brand-logos.gen.ts`); words are matched whole, accents and case ignored.
 */
const BRANDS: Partial<Record<string, Kind>> = {
  ...of('entertainment', [
    'applearcade',
    'appletv',
    'crunchyroll',
    'ea',
    'epicgames',
    'hbo',
    'hbomax',
    'mubi',
    'netflix',
    'paramountplus',
    'playstation',
    'plex',
    'rakuten',
    'steam',
    'twitch',
    'ubisoft',
    'youtube',
    'youtubetv',
  ]),
  ...of('music', [
    'applemusic',
    'audible',
    'deezer',
    'pandora',
    'shazam',
    'soundcloud',
    'spotify',
    'tidal',
    'youtubemusic',
  ]),
  ...of('productivity', [
    '1password',
    'anthropic',
    'bitwarden',
    'claude',
    'cursor',
    'dashlane',
    'deepl',
    'duolingo',
    'evernote',
    'figma',
    'github',
    'gitlab',
    'grammarly',
    'jetbrains',
    'lastpass',
    'mistralai',
    'notion',
    'obsidian',
    'perplexity',
    'raycast',
    'ticktick',
    'todoist',
    'zoom',
  ]),
  ...of('cloud', [
    'backblaze',
    'dropbox',
    'googlecloud',
    'googledrive',
    'icloud',
    'mega',
    'proton',
    'protonmail',
  ]),
  ...of('sport', ['fitbit', 'garmin', 'headspace', 'peloton', 'strava']),
  ...of('press', [
    'feedly',
    'instapaper',
    'lequipe',
    'medium',
    'newyorktimes',
    'substack',
    'theguardian',
  ]),
}

const WORDS: Partial<Record<string, Kind>> = {
  ...of('entertainment', [
    'canal',
    'disney',
    'molotov',
    'amazonprime',
    'primevideo',
    'xbox',
    'nintendo',
  ]),
  ...of('music', ['qobuz', 'napster', 'musique', 'music']),
  ...of('productivity', [
    'adobe',
    'canva',
    'chatgpt',
    'openai',
    'office',
    'microsoft',
    'linkedin',
  ]),
  ...of('cloud', ['onedrive', 'cloud', 'stockage', 'googleone', 'pcloud']),
  ...of('sport', [
    'basicfit',
    'fitness',
    'fitnesspark',
    'gym',
    'keepcool',
    'neoness',
    'sport',
    'sports',
    'salle',
    'yoga',
    'piscine',
    'climbing',
    'escalade',
  ]),
  ...of('press', [
    'figaro',
    'journal',
    'liberation',
    'magazine',
    'mediapart',
    'monde',
    'parisien',
    'presse',
    'cafeyn',
    'telerama',
    'obs',
  ]),
}

function of(kind: Kind, keys: readonly string[]): Record<string, Kind> {
  return Object.fromEntries(keys.map((key) => [key, kind]))
}

/**
 * The kind a subscription's name or chosen logo stands for, if it is a
 * well-known one: its logo (chosen, else matched from the name), then a word
 * of the name or two glued (« Basic-Fit », « Google One »).
 */
export function guessSubscriptionKind(
  item: Pick<RecurringItemDto, 'name' | 'icon'>,
): Kind | undefined {
  const chosen = item.icon?.startsWith('brand:') ? item.icon.slice(6) : null
  const slug = chosen ?? brandForName(item.name)?.slug
  const byLogo = slug === undefined ? undefined : BRANDS[slug]
  if (byLogo) return byLogo
  const words = wordsOf(item.name)
  for (let i = 0; i < words.length; i += 1) {
    const pair = words[i] + (words[i + 1] ?? '')
    const hit = WORDS[pair] ?? WORDS[words[i]]
    if (hit) return hit
  }
  return undefined
}
