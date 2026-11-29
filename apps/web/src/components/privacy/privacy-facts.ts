import {
  BotIcon,
  ClockIcon,
  DatabaseIcon,
  EyeIcon,
  MapPinIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SettingsTone } from '#/components/settings/SettingsList'

/**
 * How long the nightly backups keep a copy (ADR 0001 § 7: 7 daily, 4
 * weekly, 12 monthly). #551 may shorten it: change it here only.
 */
export const BACKUP_RETENTION_MONTHS = 12

export type PrivacyFact = {
  key: string
  icon: LucideIcon
  tone: SettingsTone
  /** Two or three words. */
  title: string
  /** One short line under the title. */
  short: string
  /** The whole answer, a sentence or two. */
  detail: string
}

/**
 * The testers' notice (#552): what is stored, where, who can read it, how
 * long, and what leaves the server. Plain facts, no legal wording; each one
 * must stay true (the infra repo holds the server and the backups).
 */
export const PRIVACY_FACTS: PrivacyFact[] = [
  {
    key: 'what',
    icon: DatabaseIcon,
    tone: 'primary',
    title: 'Vos relevés',
    short: 'Opérations, soldes, placements',
    detail:
      'Les relevés que vous importez, vos opérations, soldes, budgets, enveloppes, placements et contacts, et la clé publique de vos portefeuilles crypto.',
  },
  {
    key: 'where',
    icon: MapPinIcon,
    tone: 'info',
    title: 'En Europe',
    short: 'Un serveur, une copie chiffrée',
    detail:
      'Sur un serveur loué dans l’Union européenne. Chaque nuit, une copie chiffrée part chez un second hébergeur, lui aussi dans l’Union européenne.',
  },
  {
    key: 'who',
    icon: EyeIcon,
    tone: 'warning',
    title: 'L’admin',
    short: 'Le seul qui peut tout lire',
    detail:
      'La personne qui gère le serveur, celle qui vous a invité, peut techniquement tout lire. Les autres utilisateurs ne voient jamais vos données, seulement ce que vous partagez avec eux.',
  },
  {
    key: 'tracking',
    icon: ShieldCheckIcon,
    tone: 'success',
    title: 'Aucun traceur',
    short: 'Ni pub, ni statistiques',
    detail:
      'Aucune statistique d’usage, aucune publicité. Les cours des cryptos sont demandés sans vos quantités ni vos montants.',
  },
  {
    key: 'claude',
    icon: BotIcon,
    tone: 'muted',
    title: 'Claude, au choix',
    short: 'Rien ne sort sans vous',
    detail:
      'Si vous branchez Claude (Réglages › Claude et accès), ce qu’il lit de vos comptes passe par Anthropic. Sans ce branchement, rien ne sort du serveur.',
  },
  {
    key: 'how-long',
    icon: ClockIcon,
    tone: 'danger',
    title: `${BACKUP_RETENTION_MONTHS} mois de copies`,
    short: 'Après la suppression du compte',
    detail: `Vos données restent tant que votre compte existe. Une fois le compte supprimé, les copies de sauvegarde en gardent une trace jusqu’à ${BACKUP_RETENTION_MONTHS} mois.`,
  },
]
