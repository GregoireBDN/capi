/**
 * The French name of every icon a category can take (#266), by its Lucide
 * name, in the picker's order: read by `@capi/ui` and by the phone app, which
 * each draw the icons with their own library.
 */
export const CATEGORY_ICON_LABELS = {
  house: 'Maison',
  'key-round': 'Clé',
  sofa: 'Canapé',
  wrench: 'Clé à molette',
  hammer: 'Marteau',
  zap: 'Éclair',
  flame: 'Flamme',
  droplet: 'Goutte',
  wifi: 'Wi-Fi',
  smartphone: 'Téléphone',
  tv: 'Télévision',
  'shopping-cart': 'Caddie',
  utensils: 'Couverts',
  coffee: 'Café',
  beer: 'Bière',
  car: 'Voiture',
  fuel: 'Carburant',
  bus: 'Bus',
  'train-front': 'Train',
  bike: 'Vélo',
  plane: 'Avion',
  'baggage-claim': 'Bagages',
  repeat: 'Répétition',
  shield: 'Bouclier',
  'heart-pulse': 'Santé',
  pill: 'Médicament',
  stethoscope: 'Stéthoscope',
  'shopping-bag': 'Sac',
  shirt: 'Vêtement',
  scissors: 'Ciseaux',
  sparkles: 'Étincelles',
  ticket: 'Billet',
  film: 'Cinéma',
  music: 'Musique',
  'gamepad-2': 'Jeux',
  dumbbell: 'Sport',
  'book-open': 'Livre',
  'graduation-cap': 'Études',
  'party-popper': 'Fête',
  baby: 'Bébé',
  'paw-print': 'Animaux',
  'flower-2': 'Fleur',
  gift: 'Cadeau',
  users: 'Personnes',
  'heart-handshake': 'Entraide',
  landmark: 'Banque',
  banknote: 'Billet de banque',
  receipt: 'Reçu',
  wallet: 'Portefeuille',
  tag: 'Étiquette',
  briefcase: 'Travail',
  'building-2': 'Immeuble',
  'hand-heart': 'Main et cœur',
  'hand-coins': 'Aide',
  'undo-2': 'Retour',
  coins: 'Pièces',
  'arrow-left-right': 'Virement',
  'piggy-bank': 'Tirelire',
  'trending-up': 'Placement',
  'circle-help': 'Point d’interrogation',
} as const

const NAMES = Object.keys(CATEGORY_ICON_LABELS) as CategoryIconKey[]

export type CategoryIconKey = keyof typeof CATEGORY_ICON_LABELS

function normalized(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

/** The icons whose French name or key holds the text; all of them for ''. */
export function searchIconNames(query: string): readonly CategoryIconKey[] {
  const needle = normalized(query)
  if (!needle) return NAMES
  return NAMES.filter(
    (name) =>
      normalized(CATEGORY_ICON_LABELS[name]).includes(needle) ||
      name.includes(needle),
  )
}
