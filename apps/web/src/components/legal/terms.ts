import { CONTROLLER, HOST } from './controller'
import type { LegalSection } from './legal-text'

/**
 * `/conditions` (#571): the terms of use and the legal notice (LCEN art. 6),
 * in plain French. A free service run by a private person: no price, no
 * commitment, no advice.
 */
export const TERMS: readonly LegalSection[] = [
  {
    id: 'objet',
    title: 'Capi en deux mots',
    blocks: [
      'Capi vous aide à suivre vos comptes à partir des relevés que vous importez : opérations, budgets, épargne, sommes dues. Il est gratuit, sans publicité, ouvert sur invitation et géré par un particulier, sans but commercial.',
      'En créant votre compte, vous acceptez ces conditions et la politique de confidentialité.',
    ],
  },
  {
    id: 'compte',
    title: 'Votre compte',
    blocks: [
      {
        list: [
          'Un compte par personne, pour vous-même, à partir de 18 ans.',
          'Gardez votre mot de passe pour vous et activez la connexion sans mot de passe si vous pouvez. Prévenez-nous si vous pensez que quelqu’un d’autre y a accès.',
          'Vous pouvez supprimer votre compte à tout moment, dans Réglages › Compte › Supprimer le compte.',
        ],
      },
    ],
  },
  {
    id: 'limites',
    title: 'Ce que Capi n’est pas',
    blocks: [
      {
        list: [
          'Ni une banque, ni un conseiller financier ou fiscal. Capi ne déplace pas d’argent. Il ne lit un compte à votre banque que si vous l’avez relié, avec votre accord.',
          'Les chiffres sont calculés à partir de ce que vous importez et saisissez : ils peuvent être incomplets ou faux. Pour toute décision, votre banque fait foi.',
        ],
      },
    ],
  },
  {
    id: 'usage',
    title: 'Ce que vous vous engagez à ne pas faire',
    blocks: [
      {
        list: [
          'Importer les relevés de quelqu’un d’autre sans son accord.',
          'Chercher à accéder aux données d’un autre utilisateur, à contourner les protections ou à surcharger le service.',
          'Utiliser Capi pour une activité illégale.',
        ],
      },
      'En cas d’abus, le compte peut être suspendu, après vous avoir prévenu sauf urgence.',
    ],
  },
  {
    id: 'disponibilite',
    title: 'Disponibilité',
    blocks: [
      'Capi est fourni tel quel, sans garantie de disponibilité. Il peut être interrompu pour une mise à jour ou une panne. Une copie est faite chaque nuit, mais gardez vos relevés et téléchargez vos données de temps en temps (Réglages › Mes données).',
      'Si Capi devait fermer, vous seriez prévenu au moins 30 jours avant, le temps de télécharger vos données.',
    ],
  },
  {
    id: 'responsabilite',
    title: 'Responsabilité',
    blocks: [
      'Service gratuit, Capi ne peut être tenu responsable d’une décision prise à partir de ses chiffres, ni d’une interruption. Cela ne limite en rien vos droits en cas de faute grave ou de manquement à la protection de vos données.',
    ],
  },
  {
    id: 'changements',
    title: 'Si ces conditions changent',
    blocks: [
      'Un changement vous est annoncé au moins 15 jours avant de s’appliquer. Si vous n’êtes pas d’accord, vous pouvez télécharger vos données et supprimer votre compte.',
      'Ces conditions relèvent du droit français.',
    ],
  },
  {
    id: 'mentions',
    title: 'Mentions légales',
    blocks: [
      {
        list: [
          `Éditeur et directeur de la publication : ${CONTROLLER.name}, particulier. Ses coordonnées sont tenues à la disposition de l’hébergeur (article 6-III-2 de la loi pour la confiance dans l’économie numérique).`,
          `Hébergeur : ${HOST.name}, ${HOST.address}.`,
        ],
      },
      { link: CONTROLLER.email, href: `mailto:${CONTROLLER.email}` },
    ],
  },
]
