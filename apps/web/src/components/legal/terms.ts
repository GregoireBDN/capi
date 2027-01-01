import { CONTROLLER, HOST } from './controller'
import type { LegalSection } from './legal-text'

/**
 * `/conditions` (#571): the terms of use and the legal notice (LCEN art. 6),
 * in plain French. A free service run by a private person: no price, no
 * commitment, no advice. « Je » is that person, as on « Confidentialité ».
 */
export const TERMS: readonly LegalSection[] = [
  {
    id: 'objet',
    title: 'Capi en deux mots',
    glyph: 'quotes',
    tone: 'blue',
    blocks: [
      'Capi t’aide à suivre tes comptes à partir des relevés que tu importes : opérations, budgets, épargne, sommes dues. Il est gratuit, sans publicité, ouvert sur invitation et géré par un particulier, sans but commercial.',
      'En créant ton compte, tu acceptes ces conditions et la politique de confidentialité.',
    ],
  },
  {
    id: 'compte',
    title: 'Ton compte',
    glyph: 'user',
    tone: 'blue',
    blocks: [
      {
        list: [
          'Un compte par personne, pour toi-même, à partir de 18 ans.',
          'Garde ton mot de passe pour toi et active la connexion sans mot de passe si tu peux. Préviens-moi si tu penses que quelqu’un d’autre y a accès.',
          'Tu peux supprimer ton compte à tout moment : Réglages › Compte › Supprimer le compte.',
        ],
      },
    ],
  },
  {
    id: 'limites',
    title: 'Ce que Capi n’est pas',
    glyph: 'bank',
    tone: 'violet',
    blocks: [
      {
        list: [
          {
            lead: 'Ni une banque, ni un conseiller',
            text: 'financier ou fiscal. Capi ne déplace pas d’argent. Il ne lit un compte à ta banque que si tu l’as relié, avec ton accord.',
          },
          {
            lead: 'Pas infaillible.',
            text: 'Les chiffres viennent de ce que tu importes et saisis : ils peuvent être incomplets ou faux. Pour toute décision, c’est ta banque qui fait foi.',
          },
        ],
      },
    ],
  },
  {
    id: 'usage',
    title: 'Ce qui est interdit',
    glyph: 'prohibit',
    tone: 'violet',
    blocks: [
      {
        list: [
          'Importer les relevés de quelqu’un d’autre sans son accord.',
          'Chercher à voir les données d’un autre utilisateur, à contourner les protections ou à surcharger le service.',
          'Utiliser Capi pour une activité illégale.',
        ],
      },
      'En cas d’abus, ton compte peut être suspendu. Tu es prévenu avant, sauf urgence.',
    ],
  },
  {
    id: 'disponibilite',
    title: 'Si Capi s’arrête',
    glyph: 'power',
    tone: 'orange',
    blocks: [
      'Capi est fourni tel quel, sans garantie d’être toujours disponible : une mise à jour ou une panne peut l’interrompre. Une copie est faite chaque nuit, mais garde tes relevés et télécharge tes données de temps en temps (Réglages › Mes données).',
      'Si Capi devait fermer, tu serais prévenu au moins 30 jours avant, le temps de télécharger tes données.',
    ],
  },
  {
    id: 'responsabilite',
    title: 'Responsabilité',
    glyph: 'scales',
    tone: 'orange',
    blocks: [
      'Capi est gratuit : il ne peut être tenu responsable d’une décision prise à partir de ses chiffres, ni d’une interruption. Cela n’enlève rien à tes droits en cas de faute grave ou de manquement à la protection de tes données.',
    ],
  },
  {
    id: 'changements',
    title: 'Si ces conditions changent',
    glyph: 'arrows-clockwise',
    tone: 'green',
    blocks: [
      'Un changement t’est annoncé au moins 15 jours avant de s’appliquer. Si tu n’es pas d’accord, tu peux télécharger tes données et supprimer ton compte.',
      'Ces conditions relèvent du droit français.',
    ],
  },
  {
    id: 'mentions',
    title: 'Mentions légales',
    glyph: 'file-text',
    tone: 'green',
    blocks: [
      {
        list: [
          {
            lead: 'Éditeur et directeur de la publication :',
            text: `${CONTROLLER.name}, particulier. Ses coordonnées sont tenues à la disposition de l’hébergeur (article 6-III-2 de la loi pour la confiance dans l’économie numérique).`,
          },
          { lead: 'Hébergeur :', text: `${HOST.name}, ${HOST.address}.` },
        ],
      },
      { link: CONTROLLER.email, href: `mailto:${CONTROLLER.email}` },
    ],
  },
]
