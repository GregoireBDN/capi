import { BACKUP_RETENTION_MONTHS } from '@capi/shared/privacy'
import { CONTROLLER } from './controller'
import type { LegalSection } from './legal-text'

/**
 * `/confidentialite` (#571): the privacy policy (GDPR art. 13), in plain
 * French. Every sentence must stay true: the register behind it is
 * `docs/gdpr/register.md`, the processors `docs/gdpr/processors.md`.
 */
export const PRIVACY_POLICY: readonly LegalSection[] = [
  {
    id: 'qui',
    title: 'Qui est responsable',
    blocks: [
      `Capi est un service gratuit, sur invitation, géré par un particulier : ${CONTROLLER.name}, responsable du traitement de vos données.`,
      'Pour toute question ou demande sur vos données :',
      { link: CONTROLLER.email, href: `mailto:${CONTROLLER.email}` },
    ],
  },
  {
    id: 'quoi',
    title: 'Ce que Capi garde',
    blocks: [
      {
        list: [
          'Votre compte : nom, adresse e-mail, votre photo si vous en ajoutez une (chiffrée, sans ses données de lieu ni d’appareil), mot de passe (jamais en clair), clés de connexion sans mot de passe de vos appareils (la partie publique seulement), la clé de votre app d’authentification (chiffrée) et vos codes de récupération (jamais en clair), appareils connectés.',
          'Vos finances : relevés importés, opérations, soldes, catégories, budgets, enveloppes, salaire et fiches de paie (montants, employeur chiffré), placements, cryptos (clé publique de portefeuille), contacts et sommes dues (et la photo d’un contact si vous en ajoutez une, chiffrée, sans ses données de lieu ni d’appareil), essence partagée (noms des voitures chiffrés, km d’un trajet, compteur kilométrique si vous le tapez), paiements notés sur le téléphone (nom de la carte chiffré et le compte qu’elle débite), bilans et notes.',
          'Vos documents, si vous en rangez dans le coffre (relevés PDF, fiches de paie, photos de tickets jointes à une opération) : chiffrés avec votre propre clé, que le serveur n’a pas. Personne d’autre que vous ne peut les lire, ni l’hébergeur ni l’administrateur.',
          'Si vous reliez votre banque : le nom de la banque, la date de fin de votre accord et des identifiants techniques chiffrés, jusqu’à ce que vous coupiez la liaison.',
          'Si vous expliquez un mot à Capi (« la salle » pour votre club de sport) : ce mot et ce qu’il désigne, chiffrés, jusqu’à ce que vous l’oubliiez dans Réglages › Mes mots. Les questions que vous posez à Capi ne sont pas gardées.',
          'Seulement si vous testez Capi : votre prénom, l’étape où vous en êtes, les jours et le temps passés dans Capi, le genre d’appareil et ce qui vous a bloqué (par exemple « relevé refusé »). Les pages ouvertes et les gestes sont comptés à part, sans votre nom. Jamais un montant, une opération, un fichier ni un texte tapé.',
          'Seulement si vous testez Capi et que vous envoyez un retour : votre prénom, vos mots, l’image de la page si vous la laissez (les montants et les noms y sont cachés), le nom de la page, la version de Capi et le modèle de l’appareil. Depuis une réponse de Capi : votre question et la réponse que vous attendiez, jamais celle de Capi. Tout est chiffré.',
          'Pour ne vous montrer que les messages qui vous concernent à l’ouverture de Capi : si vous avez déjà ouvert l’application, si vous avez un code anti-oubli, si vous êtes venu ces deux dernières semaines, et les messages déjà vus. Sur iPhone, pour proposer la saisie automatique une ou deux fois : si une opération existe et si un paiement est déjà arrivé par Apple Pay, jamais ce qu’ils contiennent.',
          'Pour la sécurité : adresse IP et page demandée dans les journaux du serveur, jamais un montant ni un libellé ; le nombre de mauvais mots de passe par adresse e-mail, 24 heures au plus.',
        ],
      },
      'Capi ne demande ni RIB, ni identifiants bancaires, ni pièce d’identité, ni numéro de téléphone. Pour relier une banque, vous vous connectez sur le site de la banque : Capi ne voit jamais votre mot de passe bancaire. Le fichier importé n’est pas gardé, seulement les lignes que vous validez, sauf si vous le rangez dans le coffre. D’un relevé PDF, Capi garde seulement une empreinte chiffrée du numéro de compte, jamais le numéro, pour reconnaître le compte la fois suivante.',
      'Un libellé bancaire peut en dire beaucoup (une pharmacie, un don, une cotisation). Capi ne les analyse pas et ne s’en sert que pour vous les montrer. Vous pouvez les modifier.',
      'Les contacts que vous ajoutez sont des personnes : n’enregistrez que le nom qui vous suffit, et une photo seulement si la personne est d’accord.',
    ],
  },
  {
    id: 'pourquoi',
    title: 'Pourquoi, et sur quelle base',
    blocks: [
      {
        list: [
          'Vous rendre le service (votre compte, vos tableaux, vos rappels) : c’est l’exécution des conditions d’utilisation que vous acceptez en créant votre compte.',
          'Protéger les comptes et les données (journaux, limites de tentatives) : l’intérêt légitime de tous les utilisateurs à ce que leurs données soient en sécurité.',
          'Améliorer Capi avec les personnes qui le testent : l’intérêt légitime à comprendre ce qui bloque. Vous pouvez dire non quand vous voulez dans Réglages › Confidentialité : ce qui a été compté avec votre nom est alors effacé.',
          'Vous envoyer des notifications sur le téléphone : votre accord, que vous retirez quand vous voulez dans Réglages › Notifications.',
        ],
      },
      'Aucune publicité, aucun outil de mesure extérieur, aucun profilage. La catégorisation automatique est une suggestion que vous corrigez, jamais une décision.',
    ],
  },
  {
    id: 'acces',
    title: 'Qui peut lire vos données',
    blocks: [
      {
        list: [
          'Vous.',
          'Les personnes avec qui vous partagez quelque chose (un contact lié), et seulement ce que vous partagez.',
          'La personne qui gère le serveur, comme tout hébergeur, en a techniquement les moyens. Elle ne consulte pas vos données sauf si vous lui demandez de l’aide. Tout accès direct à la base en dehors de l’application est enregistré et vous est montré dans Réglages › Confidentialité.',
        ],
      },
      'Si vous testez Capi, la personne qui vous a invité voit aussi ce qui est compté de votre essai et les retours que vous lui envoyez (plus haut), rien d’autre. Pour corriger Capi, elle peut faire lire à l’assistant Claude (Anthropic, États-Unis) vos mots, la page et l’appareil, sans votre prénom ni l’image.',
      'Pour choisir à qui montrer un message dans Capi, elle voit votre prénom, si vous avez l’application et un code anti-oubli, et si vous venez encore. Elle voit combien de personnes ont vu un message, pas lesquelles.',
      'Les autres utilisateurs ne voient jamais vos données.',
    ],
  },
  {
    id: 'prestataires',
    title: 'Qui d’autre',
    blocks: [
      {
        list: [
          'Hostinger loue le serveur, situé dans l’Union européenne.',
          'Un second hébergeur, dans l’Union européenne, garde chaque nuit une copie chiffrée de la base. Il ne peut pas la lire.',
          'Resend envoie les e-mails de Capi (invitation, vérification, rappels). C’est une société américaine : l’adresse e-mail et le texte du message transitent par les États-Unis, encadrés par le Data Privacy Framework UE–États-Unis et des clauses contractuelles types. Ils ne contiennent ni solde ni libellé bancaire. Seul l’e-mail sur une dépense partagée entre amis en donne le nom, la date et le montant, et le mot de votre ami s’il la conteste ; vous pouvez l’arrêter dans Réglages › Notifications.',
          'L’application iPhone est distribuée par Apple (TestFlight) : Apple sait que vous l’installez, avec votre compte Apple, et ne reçoit rien de vos comptes ni de ce que vous faites dans Capi. Elle ne contient aucun outil de mesure ni de suivi.',
          'Seule exception : les notifications de cette application passent par Apple, qui peut en lire le titre et la ligne de texte. Ils ne contiennent jamais de montant, de solde, de libellé bancaire ni de numéro de compte.',
          'Le service de notifications de votre navigateur (Apple, Google, Mozilla) transmet un message chiffré qu’il ne peut pas lire.',
          'Si vous reliez votre banque, Enable Banking, société finlandaise agréée, lit les opérations du compte choisi et les transmet à Capi. L’accès est en lecture seule, avec votre accord donné à la banque, pour une durée limitée, et vous pouvez le couper à tout moment. Cette liaison n’est pas ouverte à tous les comptes Capi.',
          'Si vous calculez les km d’un trajet depuis deux adresses (Essence, Au km), le serveur envoie les adresses tapées à l’IGN (Géoplateforme, service public français) pour trouver l’itinéraire. Rien d’autre ne part avec elles, et Capi ne les garde pas : seuls les km sont enregistrés.',
          'Les cours des cryptos sont demandés à CoinGecko sans rien qui vous concerne : ni quantité, ni montant.',
          'Les cours des actions et des fonds peuvent être demandés à EODHD, avec le code public du titre seulement : ni quantité, ni montant, ni nom. Ce service n’est pas ouvert à tous les comptes Capi.',
          'Si vous liez votre compte Google (Réglages › Sécurité), Google sait que vous vous connectez à Capi. Capi ne reçoit de Google qu’un identifiant, gardé sous forme d’empreinte : ni votre nom, ni vos e-mails, ni vos fichiers.',
          'Si vous touchez « Photo Google » (Réglages › Compte), Capi demande à Google votre photo de profil, cette fois-là seulement, et n’en garde que l’image que vous enregistrez.',
          'Si vous choisissez un fichier dans Google Drive, Capi ne peut lire que les fichiers que vous choisissez, le temps de les importer ; l’accès est oublié au bout d’une heure au plus et n’est jamais enregistré.',
        ],
      },
      'Si vous branchez Claude, ChatGPT ou Gemini (Menu › Assistants), ce qu’il lit de vos comptes passe par Anthropic, OpenAI ou Google, à votre demande et selon votre propre contrat avec eux. Sans ce branchement, Capi n’envoie rien de vos finances à une IA.',
    ],
  },
  {
    id: 'duree',
    title: 'Combien de temps',
    blocks: [
      {
        list: [
          'Vos données : tant que votre compte existe.',
          `Les copies de sauvegarde : jusqu’à ${BACKUP_RETENTION_MONTHS} mois après la suppression de votre compte, puis plus rien.`,
          'Les journaux du serveur : 90 jours au plus, puis effacés.',
          'Si vous testez Capi : ce qui est compté avec votre nom, 3 mois ; les totaux sans nom, 13 mois. Un retour envoyé : effacé 90 jours après avoir été réglé.',
          'Le journal de ce que vos assistants ont modifié (Menu › Assistants) : 12 mois. Il ne garde que le genre de lignes, leur nombre et leurs identifiants, jamais un libellé ni un montant.',
          'Un message montré à l’ouverture de Capi, et le fait que vous l’avez vu : 90 jours après sa fin. La proposition de saisie automatique, et le fait que vous l’avez vue : tant que votre compte existe.',
          'Les e-mails chez Resend : 30 jours.',
          'Une session reste ouverte 30 jours sans utilisation. Un lien de vérification vaut 24 heures, un lien de mot de passe oublié 1 heure, un code de connexion envoyé par e-mail 10 minutes, une invitation 7 jours. Une invitation jamais acceptée est effacée, avec le nom et l’adresse de la personne invitée, 30 jours après son expiration.',
        ],
      },
    ],
  },
  {
    id: 'droits',
    title: 'Vos droits',
    blocks: [
      'Vous pouvez à tout moment, sans frais :',
      {
        list: [
          'obtenir une copie de vos données et les emporter : Réglages › Mes données › Télécharger mes données ;',
          'les corriger : directement dans l’application (votre adresse e-mail, sur demande) ;',
          'les effacer : Réglages › Compte › Supprimer le compte ;',
          'limiter leur utilisation ou vous y opposer, retirer votre accord aux notifications, dire non au suivi des testeurs.',
        ],
      },
      'Pour ce qui ne se fait pas dans l’application, écrivez à l’adresse ci-dessous. Réponse sous un mois au plus.',
      { link: CONTROLLER.email, href: `mailto:${CONTROLLER.email}` },
      'Si la réponse ne vous convient pas, vous pouvez vous adresser à la CNIL :',
      { link: 'cnil.fr/plaintes', href: 'https://www.cnil.fr/fr/plaintes' },
    ],
  },
  {
    id: 'securite',
    title: 'Sécurité',
    blocks: [
      'Connexion chiffrée uniquement, mots de passe et codes jamais gardés en clair, connexion sans mot de passe, séparation stricte des données de chaque utilisateur dans la base, sauvegardes chiffrées, aucun script de tiers dans les pages.',
      'En cas de fuite qui vous concerne, la CNIL est prévenue sous 72 heures et vous êtes prévenu directement si le risque pour vous est élevé.',
    ],
  },
  {
    id: 'cookies',
    title: 'Cookies',
    blocks: [
      'Capi ne pose que les cookies de session, indispensables pour rester connecté. Aucun cookie de mesure d’audience ni de publicité : il n’y a donc rien à accepter. Si vous testez Capi, votre appareil garde aussi la liste des pages déjà comptées cette semaine, effacée si vous dites non.',
    ],
  },
  {
    id: 'changements',
    title: 'Si cette politique change',
    blocks: [
      'Un changement important vous est annoncé dans Capi ou par e-mail avant de s’appliquer. La date de la dernière mise à jour est en haut de cette page.',
    ],
  },
]
