import { BACKUP_RETENTION_MONTHS } from '@capi/shared/privacy'
import { CONTROLLER } from './controller'
import type { LegalSection } from './legal-text'

/**
 * `/confidentialite` (#571): the privacy policy (GDPR art. 13), in plain
 * French. Every sentence must stay true: the register behind it is
 * `docs/gdpr/register.md`, the processors `docs/gdpr/processors.md`.
 * « Verrouillé » is the app's word for encrypted.
 */
export const PRIVACY_POLICY: readonly LegalSection[] = [
  {
    id: 'qui',
    title: 'Qui s’en occupe',
    glyph: 'user',
    tone: 'blue',
    blocks: [
      `Capi est un service gratuit, sur invitation, géré par un particulier : ${CONTROLLER.name}, responsable du traitement de tes données. Ici, « je », c’est lui.`,
      'Pour toute question ou demande sur tes données :',
      { link: CONTROLLER.email, href: `mailto:${CONTROLLER.email}` },
    ],
  },
  {
    id: 'quoi',
    title: 'Ce que Capi garde',
    glyph: 'database',
    tone: 'blue',
    blocks: [
      {
        list: [
          {
            lead: 'Ton compte :',
            text: 'nom, adresse e-mail, ta photo si tu en ajoutes une (verrouillée, sans le lieu ni l’appareil), mot de passe (jamais lisible), de quoi reconnaître tes appareils pour la connexion sans mot de passe (la partie publique seulement), le secret de ton app d’authentification (verrouillé), tes codes de récupération (jamais lisibles) et les appareils connectés.',
          },
          {
            lead: 'Tes finances :',
            text: 'relevés importés, opérations, soldes, taux des livrets, catégories, budgets, enveloppes, salaire et fiches de paie (montants, employeur verrouillé), placements, cryptos (la clé publique de ton portefeuille), bilans et notes. Aussi les paiements notés sur le téléphone : le nom de la carte, verrouillé, et le compte qu’elle débite.',
          },
          {
            lead: 'Tes partages :',
            text: 'contacts et sommes dues, la photo d’un contact si tu en ajoutes une (verrouillée, sans le lieu ni l’appareil), essence partagée (noms des voitures verrouillés, km d’un trajet, compteur kilométrique si tu le tapes).',
          },
          {
            lead: 'Tes documents,',
            text: 'si tu en ranges dans le coffre (relevés PDF, fiches de paie, photos de tickets) : verrouillés pour toi seul. Le serveur n’a pas de quoi les ouvrir. Personne d’autre ne peut les lire, ni l’hébergeur ni moi.',
          },
          {
            lead: 'Ta banque, si tu la relies :',
            text: 'son nom, la date de fin de ton accord et des identifiants techniques verrouillés, jusqu’à ce que tu coupes la liaison.',
          },
          {
            lead: 'Tes mots :',
            text: 'si tu expliques un mot à Capi (« la salle » pour ton club de sport), ce mot et ce qu’il désigne, verrouillés, jusqu’à ce que tu l’oublies dans Réglages › Mes mots. Les questions que tu poses à Capi ne sont pas gardées.',
          },
          {
            lead: 'Les messages de Capi :',
            text: 'pour ne te montrer que ceux qui te concernent, si tu as déjà ouvert l’application, si tu as un code anti-oubli, si tu es venu ces deux dernières semaines, et les messages déjà vus. Sur iPhone, pour proposer la saisie automatique une ou deux fois : si une opération existe et si un paiement est déjà arrivé par Apple Pay, jamais ce qu’ils contiennent.',
          },
          {
            lead: 'La sécurité :',
            text: 'adresse IP et page demandée dans les journaux du serveur, jamais un montant ni le nom d’une opération ; le nombre de mauvais mots de passe par adresse e-mail, 24 heures au plus.',
          },
        ],
      },
    ],
  },
  {
    id: 'testeurs',
    title: 'Si tu testes Capi',
    glyph: 'flask',
    tone: 'blue',
    blocks: [
      {
        list: [
          {
            lead: 'Ton essai :',
            text: 'ton prénom, l’étape où tu en es, les jours et le temps passés dans Capi, le genre d’appareil et ce qui t’a bloqué (par exemple « relevé refusé »). Les pages ouvertes et les gestes sont comptés à part, sans ton nom. Jamais un montant, une opération, un fichier ni un texte tapé.',
          },
          {
            lead: 'Un retour que tu envoies :',
            text: 'ton prénom, tes mots, l’image de la page si tu la laisses (les montants et les noms y sont cachés), le nom de la page, la version de Capi et le modèle de l’appareil. Depuis une réponse de Capi : ta question et la réponse que tu attendais, jamais celle de Capi. Tout est verrouillé.',
          },
        ],
      },
      'La personne qui t’a invité voit cela, rien d’autre. Pour corriger Capi, elle peut faire lire à l’assistant Claude (Anthropic, États-Unis) tes mots, la page et l’appareil, sans ton prénom ni l’image.',
      'Tu peux dire non quand tu veux dans Réglages › Confidentialité : ce qui a été compté avec ton nom est alors effacé.',
    ],
  },
  {
    id: 'jamais',
    title: 'Ce que Capi ne demande pas',
    glyph: 'prohibit',
    tone: 'blue',
    blocks: [
      'Ni RIB, ni identifiants bancaires, ni pièce d’identité, ni numéro de téléphone. Pour relier une banque, tu te connectes sur le site de la banque : Capi ne voit jamais ton mot de passe bancaire.',
      'Le fichier importé n’est pas gardé, seulement les lignes que tu valides, sauf si tu le ranges dans le coffre. D’un relevé PDF, Capi garde une empreinte verrouillée du numéro de compte, jamais le numéro, pour reconnaître le compte la fois suivante.',
      'Le nom d’une opération peut en dire beaucoup (une pharmacie, un don, une cotisation). Capi ne cherche pas à en déduire quoi que ce soit sur toi : il s’en sert pour te les montrer et les ranger. Tu peux les modifier.',
      'Les contacts que tu ajoutes sont des personnes : n’enregistre que le nom qui te suffit, et une photo seulement si la personne est d’accord.',
    ],
  },
  {
    id: 'pourquoi',
    title: 'Pourquoi, et de quel droit',
    glyph: 'scales',
    tone: 'violet',
    blocks: [
      {
        list: [
          {
            lead: 'Faire marcher Capi',
            text: '(ton compte, tes tableaux, tes rappels) : c’est l’exécution des conditions que tu acceptes en créant ton compte.',
          },
          {
            lead: 'Protéger les comptes',
            text: '(journaux, limites de tentatives) : l’intérêt légitime de tous à ce que leurs données soient en sécurité.',
          },
          {
            lead: 'Améliorer Capi avec ceux qui le testent :',
            text: 'l’intérêt légitime à comprendre ce qui bloque. Tu peux dire non.',
          },
          {
            lead: 'T’envoyer des notifications :',
            text: 'ton accord, que tu retires quand tu veux dans Réglages › Notifications.',
          },
        ],
      },
      'Aucune publicité, aucun outil de mesure extérieur, aucun profilage. Le rangement automatique par catégorie est une suggestion que tu corriges, jamais une décision.',
    ],
  },
  {
    id: 'acces',
    title: 'Qui peut lire tes données',
    glyph: 'eye',
    tone: 'violet',
    blocks: [
      {
        list: [
          { lead: 'Toi.', text: '' },
          {
            lead: 'Les personnes avec qui tu partages',
            text: 'quelque chose (un contact lié), et seulement ce que tu partages.',
          },
          {
            lead: 'Moi, qui gère le serveur :',
            text: 'comme tout hébergeur, j’en ai techniquement les moyens. Je ne consulte pas tes données, sauf si tu me demandes de l’aide. Tout accès direct à la base en dehors de l’application est noté et t’est montré dans Réglages › Confidentialité.',
          },
        ],
      },
      'Pour choisir à qui montrer un message dans Capi, je vois ton prénom, si tu as l’application et un code anti-oubli, et si tu viens encore. Je vois combien de personnes ont vu un message, pas lesquelles.',
      'Les autres utilisateurs ne voient jamais tes données.',
    ],
  },
  {
    id: 'prestataires',
    title: 'Par qui elles passent',
    glyph: 'paper-plane-tilt',
    tone: 'violet',
    blocks: [
      'Toujours :',
      {
        list: [
          {
            lead: 'Hostinger',
            text: 'loue le serveur, situé dans l’Union européenne.',
          },
          {
            lead: 'Un second hébergeur,',
            text: 'dans l’Union européenne, garde chaque nuit une copie verrouillée de la base. Il ne peut pas la lire.',
          },
          {
            lead: 'Resend',
            text: 'envoie les e-mails de Capi (invitation, vérification, rappels). C’est une société américaine : ton adresse e-mail et le texte du message passent par les États-Unis, encadrés par le Data Privacy Framework UE–États-Unis et des clauses contractuelles types. Ils ne contiennent ni solde ni nom d’opération bancaire. Seul l’e-mail sur une dépense partagée entre amis en donne le nom, la date et le montant, et le mot de ton ami s’il la conteste ; tu peux l’arrêter dans Réglages › Notifications.',
          },
        ],
      },
      'Selon ce que tu utilises :',
      {
        list: [
          {
            lead: 'L’application iPhone',
            text: 'est distribuée par Apple (TestFlight) : Apple sait que tu l’installes, avec ton compte Apple, et ne reçoit rien de tes comptes ni de ce que tu fais dans Capi. Elle ne contient aucun outil de mesure ni de suivi.',
          },
          {
            lead: 'Ses notifications',
            text: 'passent par Apple, qui peut en lire le titre et la ligne de texte. Ils ne contiennent jamais de montant, de solde, de nom d’opération bancaire ni de numéro de compte.',
          },
          {
            lead: 'Les notifications du navigateur',
            text: '(Apple, Google, Mozilla) sont transmises verrouillées : ce service ne peut pas les lire.',
          },
          {
            lead: 'Ta banque reliée :',
            text: 'Enable Banking, société finlandaise agréée, lit les opérations du compte choisi et les transmet à Capi. Elle ne peut que lire, avec ton accord donné à la banque, pour une durée limitée, et tu peux la couper à tout moment. Cette liaison n’est pas ouverte à tous les comptes Capi.',
          },
          {
            lead: 'Claude, ChatGPT ou Gemini',
            text: '(Menu › Assistants) : si tu en branches un, ce qu’il lit de tes comptes passe par Anthropic, OpenAI ou Google, à ta demande et selon ton propre contrat avec eux. Sans ce branchement, Capi n’envoie rien de tes finances à une IA.',
          },
          {
            lead: 'Les km d’un trajet',
            text: 'calculés depuis deux adresses (Essence, Au km) : le serveur envoie les adresses tapées à l’IGN (Géoplateforme, service public français) pour trouver l’itinéraire. Rien d’autre ne part avec elles, et Capi ne les garde pas : seuls les km sont enregistrés.',
          },
          {
            lead: 'Les cours des cryptos',
            text: 'sont demandés à CoinGecko sans rien qui te concerne : ni quantité, ni montant.',
          },
          {
            lead: 'Les cours et les dividendes des actions et des fonds',
            text: 'peuvent être demandés à EODHD, avec le code public du titre seulement : ni quantité, ni montant, ni nom. Ce service n’est pas ouvert à tous les comptes Capi.',
          },
          {
            lead: 'Ton compte Google,',
            text: 'si tu le lies (Réglages › Sécurité) : Google sait que tu te connectes à Capi. Capi ne reçoit de Google qu’un identifiant, gardé sous forme d’empreinte : ni ton nom, ni tes e-mails, ni tes fichiers.',
          },
          {
            lead: '« Photo Google »',
            text: '(Réglages › Compte) : Capi demande à Google ta photo de profil, cette fois-là seulement, et ne garde que l’image que tu enregistres.',
          },
          {
            lead: 'Google Drive :',
            text: 'Capi ne peut lire que les fichiers que tu choisis, le temps de les importer. L’accès est oublié au bout d’une heure au plus et n’est jamais enregistré.',
          },
        ],
      },
    ],
  },
  {
    id: 'duree',
    title: 'Combien de temps',
    glyph: 'hourglass-medium',
    tone: 'orange',
    blocks: [
      {
        list: [
          { lead: 'Tes données :', text: 'tant que ton compte existe.' },
          {
            lead: 'Les copies de sauvegarde :',
            text: `jusqu’à ${BACKUP_RETENTION_MONTHS} mois après la suppression de ton compte, puis plus rien.`,
          },
          {
            lead: 'Les journaux du serveur :',
            text: '90 jours au plus, puis effacés.',
          },
          {
            lead: 'Si tu testes Capi :',
            text: 'ce qui est compté avec ton nom, 3 mois ; les totaux sans nom, 13 mois. Un retour envoyé : effacé 90 jours après avoir été réglé.',
          },
          {
            lead: 'Ce que tes assistants ont modifié',
            text: '(Menu › Assistants) : 12 mois. Ce journal ne garde que le genre de lignes, leur nombre et leurs identifiants, jamais un nom d’opération ni un montant.',
          },
          {
            lead: 'Un message montré à l’ouverture de Capi,',
            text: 'et le fait que tu l’as vu : 90 jours après sa fin. La proposition de saisie automatique, et le fait que tu l’as vue : tant que ton compte existe.',
          },
          { lead: 'Les e-mails chez Resend :', text: '30 jours.' },
          {
            lead: 'Une session',
            text: 'reste ouverte 30 jours sans utilisation. Un lien de vérification vaut 24 heures, un lien de mot de passe oublié 1 heure, un code de connexion envoyé par e-mail 10 minutes.',
          },
          {
            lead: 'Une invitation',
            text: 'vaut 7 jours. Jamais acceptée, elle est effacée, avec le nom et l’adresse de la personne invitée, 30 jours après son expiration.',
          },
        ],
      },
    ],
  },
  {
    id: 'droits',
    title: 'Tes droits',
    glyph: 'user-check',
    tone: 'orange',
    blocks: [
      'À tout moment, sans frais, tu peux :',
      {
        list: [
          {
            lead: 'Emporter une copie de tes données :',
            text: 'Réglages › Mes données › Télécharger mes données.',
          },
          {
            lead: 'Les corriger :',
            text: 'directement dans l’application (ton adresse e-mail, sur demande).',
          },
          {
            lead: 'Les effacer :',
            text: 'Réglages › Compte › Supprimer le compte.',
          },
          {
            lead: 'Dire non :',
            text: 'limiter leur utilisation ou t’y opposer, retirer ton accord aux notifications, refuser le suivi des testeurs.',
          },
        ],
      },
      'Pour ce qui ne se fait pas dans l’application, écris-moi. Réponse sous un mois au plus.',
      { link: CONTROLLER.email, href: `mailto:${CONTROLLER.email}` },
      'Si la réponse ne te convient pas, tu peux t’adresser à la CNIL :',
      { link: 'cnil.fr/plaintes', href: 'https://www.cnil.fr/fr/plaintes' },
    ],
  },
  {
    id: 'securite',
    title: 'Sécurité',
    glyph: 'lock',
    tone: 'green',
    blocks: [
      'Connexion toujours protégée (HTTPS), mots de passe et codes jamais gardés lisibles, connexion sans mot de passe, séparation stricte des données de chaque utilisateur, sauvegardes verrouillées, aucun script de tiers dans les pages.',
      'En cas de fuite qui te concerne, la CNIL est prévenue sous 72 heures, et toi directement si le risque pour toi est élevé.',
    ],
  },
  {
    id: 'cookies',
    title: 'Cookies',
    glyph: 'cookie',
    tone: 'green',
    blocks: [
      'Capi ne pose que les cookies de session, indispensables pour rester connecté. Aucun cookie de mesure d’audience ni de publicité : il n’y a donc rien à accepter. Si tu testes Capi, ton appareil garde aussi la liste des pages déjà comptées cette semaine, effacée si tu dis non.',
    ],
  },
  {
    id: 'changements',
    title: 'Si cette politique change',
    glyph: 'arrows-clockwise',
    tone: 'green',
    blocks: [
      'Un changement important t’est annoncé dans Capi ou par e-mail avant de s’appliquer. La date de la dernière mise à jour est en bas de cette page.',
    ],
  },
]
