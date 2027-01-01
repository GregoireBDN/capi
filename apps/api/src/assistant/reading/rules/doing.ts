import { FILES_IT, KEPT, PAID_TRIP } from './kept'
import {
  both,
  either,
  hasAccount,
  hasAmount,
  hasCategory,
  hasEnvelope,
  hasPeriod,
  hasPerson,
  hasShop,
  isStrange,
  never,
  type Rule,
  says,
  saysEnvelope,
  told,
} from './rule'

const CLAUDE = says(/\b(?:claude|mcp|connecteur|chatgpt|gemini|ia|skill)\b/)
const STATEMENT = says(
  /\b(?:releves?|csv|exports?|historique (?:binance|de compte))\b/,
)
const PAPER = says(
  /\b(?:factures?|documents?|papiers?|justificatifs?|contrats?|garanties?|fiches? de paie|bulletins?|tickets? de caisse|recu|avis d imposition|pdf)\b/,
)
const ENVELOPE = either(saysEnvelope, hasEnvelope)

/** About Claude, about Capi itself, or nothing Capi does. */
const TALK: readonly Rule[] = [
  {
    intent: 'connect_claude',
    when: both(
      CLAUDE,
      says(
        /\b(?:(?:de)?connect\w*|connexion|integr\w+|branch\w+|reli\w+|install\w+|configur\w+|telecharg\w+|utilis\w+|acces|cle|ajout\w+|lire|voit|marche|c est quoi|a fait|peut faire|skill)\b/,
      ),
    ),
  },
  {
    // « Pourquoi j’ai dépensé plus ? »: what moved says it.
    intent: 'spending',
    when: says(
      /\bpourquoi\b.*\b(?:depens\w+|coute\w*|paye\w*)\b.*\b(?:plus|moins|autant|trop)\b/,
    ),
  },
  {
    intent: 'ask_claude',
    when: says(
      /\b(?:claude|conseil\w*|analys\w+|optimis\w+|avis(?! d (?:imposition|echeance))|strategie|tu en penses|penses tu|pourquoi|devrais|vaut mieux|bonne idee|(?<!\bete (?:tres |assez |plutot )?)raisonnable|explique moi(?! tes)|gagne assez|une facon de|prepare moi(?! un budget de \d)|un plan|(?:meilleure?|bonne?) (?:moyen|facon|maniere)|dans (?:dix|vingt|cinq|\d+) ans|comment (?:je )?(?:reduire|faire (?:des|pour(?! (?:telecharger|recuperer|exporter|importer)))|depenser moins|economiser|pourrais)|quel placement|compare louer)\b/,
    ),
  },
  {
    // A letter, a plan, a way to spend less: written or thought out.
    intent: 'ask_claude',
    when: either(
      says(
        /\b(?:ecri\w+|redig\w+|formul\w+)\b.*\b(?:mails?|lettres?|courriers?|messages?|sms|textes?)\b|\bc est quoi (?:une?|des)\b|\b(?:ca |cela )?veut dire quoi\b|\baide\w* (?:moi |nous )?a (?:mieux )?(?:reduire|depenser|economiser|epargner|budgetiser|planifier|preparer|gerer|choisir|organiser|investir)\b|^(?:budgetis\w+|planifi\w+|prepare\w*(?! (?:moi )?un budget de \d))\b/,
      ),
      both(
        says(
          /\bcombien\b.*\b(?:faut|faudrait|dois je)\b.*\b(?:epargn\w+|economis\w+|de cote)\b/,
        ),
        never(hasEnvelope),
      ),
      // « Est-ce que je peux acheter une maison »: no price, no category.
      both(
        says(
          /\b(?:(?:je|on|puis je) )(?:peux|peut|pourrais|pourrait)?(?: se| me| m| s| nous)? ?(?:permettre|acheter|offrir|payer|emprunter)\b|\bles moyens (?:de|d)\b/,
        ),
        never(hasAmount),
        // « Je peux acheter une voiture » is no question on petrol.
        either(never(hasCategory), ({ isOfCars }) => isOfCars),
        never(says(/\b(?:encore|depenser)\b/)),
      ),
    ),
  },
  {
    intent: 'help',
    when: says(
      /^(?:aide|help|aide moi|bonjour|salut|coucou|hello|merci)$|\b(?:tu (?:sais|peux|pourrais) (?:faire|repondre)|tu sers a|tu geres quoi|compris (?:quoi|ma question)|comment (?:tu|ca) marche|(?:utiliser|marche) l assistant|tes (?:fonction\w*|capacites)|t es (?:une|un|qui)|tu es (?:une|un|qui))\b/,
    ),
  },
  {
    // « Supprime ma dernière opération »: on the operation itself.
    intent: 'search',
    when: told(
      /^(?:supprim\w+|efface\w*|modifi\w+)\b(?!.*\bcategorie\b).*\b(?:operations?|depenses?|achats?|paiements?|transactions?)\b/,
    ),
  },
  {
    intent: 'out_of_scope',
    when: told(
      /\bquel temps\b|\bmeteo\b|\ble temps (?:sera|va etre)\b|^(?:achete|vends?|commande|appelle|envoie|envoyer|vire|paie|bloque|supprime(?!.*\b(?:enveloppe|budget|abonnement|forfait)\b)|passe un ordre|reserve un|fais un virement|raconte|mets de la|joue)\b/,
    ),
  },
]

/** A file, a paper, a page. */
const FILES: readonly Rule[] = [
  {
    // What is set in Réglages, and who is invited.
    intent: 'open_page',
    when: either(
      says(
        /\b(?:ou|comment) (?:est ce que |est ce qu )?(?:je |j |on |puis je |faire pour )?(?:peux |peut )?(?:regle|change|modifi|active|desactive|configure|parametre|gere|ajout|supprim)\w*\b.*\b(?:notifications?|mots? de passe|mails?|adresse|langue|theme|mode|profil|compte|reglages?|parametres?)\b/,
      ),
      told(/^(?!j ai).*\binvite\w*\b.*\b(?:capi|appli|ami|amie|quelqu un)\b/),
      says(/\bcomment\b.*\binvite\w*\b/),
    ),
  },
  {
    intent: 'bank_guide',
    when: both(
      says(/\b(?:releves?|csv|operations|historique|comptes?|exporter)\b/),
      says(
        /\b(?:comment|ou (?:trouver|cliquer|telecharger|recuperer|exporter)|c est ou|etapes?|mode d emploi|aide pour|procedure|espace client|depuis (?:la|le) \w+|je ne trouve pas|ne propose pas|recuperer mon releve)\b/,
      ),
      never(says(/\bj ai\b/)),
    ),
  },
  {
    // « Où je trouve mon relevé sur l’appli du Crédit agricole ».
    intent: 'bank_guide',
    when: both(
      says(/\b(?:releves?|csv)\b/),
      says(
        /\bou (?:est ce que )?(?:je|on) (?:peux |peut )?(?:trouve|telecharge|recupere|prend)\w*\b/,
      ),
    ),
  },
  {
    intent: 'file_document',
    when: both(PAPER, never(STATEMENT), FILES_IT),
  },
  {
    intent: 'import_file',
    when: either(
      both(
        STATEMENT,
        // « La date du dernier relevé importé » is asked.
        never(says(/\b(?:date|derniere?)\b/)),
        told(
          /\b(?:ajout\w+|import(?:e|er|ez)|charg\w+|envo[iy]\w+|depos\w+|mettre|mets|voila|te donner|t envoyer|lis|lire|gliss\w+|telecharge)\b/,
        ),
      ),
      // « J’ai téléchargé mes opérations, j’en fais quoi »
      says(
        /\bj ai (?:telecharge|exporte|recupere)\w* (?:mes|mon|ma|les|le|un|des) (?:operations|releves?|comptes?|csv|fichiers?|historique)\b/,
      ),
      told(
        /^(?:import|importe|importer|recupere|synchronise)\b|\bva chercher\b|\bfichier de ma banque\b|\bmet\w* (?:a jour )?mes comptes\b/,
      ),
    ),
  },
  {
    intent: 'open_page',
    when: told(
      /^(?:ouvr\w+(?! (?:une?|moi une?) (?:nouvelle )?(?:enveloppe|reserve|cagnotte|tirelire))|va (?:sur|dans|a)|aller|emmen\w+|amene\w*|connecter|relier|activer|creer un compte)\b|\bla page\b|\b(?:acceder|acces direct)\b|\bce (?:parametre|reglage)\b/,
    ),
  },
]

/** Set aside, capped, filed, shared: something Capi keeps changes. */
const CHANGES: readonly Rule[] = [
  {
    intent: 'create_envelope',
    when: either(
      told(
        /\bajout\w+ une (?:nouvelle )?(?:enveloppe|reserve|cagnotte|tirelire)\b/,
      ),
      told(
        /\b(?:cree\w*|nouvel(?:le)?|fais|ouvre|demarr\w+|commenc\w+)\b.*\b(?:enveloppe|reserve|cagnotte|tirelire|objectif)\b(?!.*\bdans\b)|^une (?:enveloppe|reserve|cagnotte|tirelire)\b/,
      ),
      // « Je veux économiser pour un vélo »: for what has no envelope yet.
      both(
        told(
          /\b(?:veux|voudrais|aimerais|envie|vais)\b.*\b(?:economiser|epargner|mettre\b.*\bde cote)\b.*\bpour\b|^pour\b.*\bmettre\b.*\bde cote\b/,
        ),
        never(hasEnvelope),
      ),
      // « Je veux partir au Japon cet été avec 2 000 € ».
      both(
        hasAmount,
        told(
          /\b(?:veux|voudrais|aimerais|envie|vais|veut|voudrait)\b.*\b(?:partir|voyager|aller)\b/,
        ),
        never(hasEnvelope),
      ),
      // « Il me faut 800 € pour Lisbonne en mai ».
      both(
        hasAmount,
        told(/^il (?:me |nous )?(?:faut|faudrait|faudra)\b.*\bpour\b/),
        never(hasEnvelope),
        never(hasCategory),
      ),
    ),
  },
  {
    intent: 'add_to_envelope',
    when: both(
      either(ENVELOPE, says(/\bde cote\b/)),
      either(
        // Never done here: its answer leads to the envelope.
        both(ENVELOPE, told(/\b(?:supprim\w+|efface\w*)\b/)),
        told(
          /\b(?:mets|met|mettre|r?ajout\w+|verse|gliss\w+|transfer\w+|plac\w+|retir\w+|sors|aliment\w+|rang\w+|rempli\w*|allou\w+|affect\w+|rentre|(?<!\b(?:ma|la|les|mes|une|en) )reserv\w+|pass\w+)\b/,
        ),
        both(told(/\bdans\b/), hasAmount),
      ),
      never(says(/\bbudget\b/)),
      // « Je mets de l’argent de côté » names no envelope.
      either(ENVELOPE, never(says(/\bde l argent\b/))),
    ),
  },
  {
    intent: 'set_budget',
    when: either(
      told(
        /\b(?:mets|met|mettre|pass\w+|chang\w+|baiss\w+|augment\w+|mont(?:e|er|ez|ons)|enlev\w+|supprim\w+|fix\w+|defini\w*|modifi\w+|ajust\w+|propos\w+|cree\w*|limit\w+)\b.*\b(?:budgets?|limite|cible)\b|\bbudget\b.*\bpasse a\b|\b(?:fais|fait|faire|prepar\w+|r?ajout\w+|nouveau|veux|voudrais|aimerais|faudrait)\b.*\b(?:un|nouveau|mon) (?:nouveau )?budget\b|^(?:un |nouveau )+budget\b|\b(?:limiter|plafonner)\b|\blimite plus\b/,
      ),
      both(
        hasAmount,
        hasCategory,
        told(/\b(?:max|maximum|pas plus|par mois)\b/),
      ),
    ),
  },
  {
    intent: 'share',
    when: either(
      told(
        /\b(?:partag(?:e|er|ez|eons)|divis\w+|moitie|part en deux|coup\w+ en deux|50 50|avance|(?:me|nous) doi(?:ven)?t (?:(?:les?|un|deux|trois) )+(?:tiers|quarts?)|paye (?:pour|ma part)|m (?:a|ont) (?:invite|paye (?:le|la|les|l|un|une|mon|ma|mes))|pour (?:tout le monde|\w+ et moi))\b/,
      ),
      both(
        hasAmount,
        told(/\b(?:(?:me|nous) doi(?:ven)?t|je (?:lui |leur )?dois)\b/),
      ),
      both(says(/(?<!\bqu )\bon partage\b/), never(says(/\bcombien\b/))),
      // « Ajoute Léa à cette dépense ».
      both(
        hasPerson,
        never(hasAmount),
        told(
          /\bajout\w+\b.*\b(?:transaction|operation|depense|achat|paiement)\b/,
        ),
      ),
    ),
  },
  {
    intent: 'settle_up',
    when: either(
      told(
        /\b(?:ajout|not|sais|enregistr)\w* (?:un|le) (?:nouveau )?remboursement$/,
      ),
      both(
        hasPerson,
        told(
          /\b(?:rembours\w+|rend\w*|rends?|regle\w*|quittes?|solder|annul\w+|oubli\w+|laisse tomber|payee|sa part|donne)\b/,
        ),
        never(says(/\b(?:doit|dois)\b(?!.*\b(?:oubli|annul))/)),
      ),
      both(
        hasPerson,
        told(
          /\bm (?:a|ont) (?:fait un virement|vire|envoye|file|verse|transfere|paye)\b/,
        ),
      ),
      told(
        /\b(?:oublie ce que|annule la dette|m a (?:tout )?(?:rembourse|rendu)|(?:un|de) remboursement (?:pour|a)|virement de remboursement|j ai rendu (?:l|son|leur|ses|ma|tout))\b/,
      ),
    ),
  },
  {
    intent: 'cancel_subscription',
    when: either(
      told(
        /\b(?:resili\w+|desabonn\w+|desactiv\w+|n existe plus|est termine|je (?:n ai|ne paie|paie) plus|fin de mon abonnement|plus d abonnement)\b/,
      ),
      both(
        told(
          /\b(?:arret\w+|annul\w+|stop\w*|suppr\w+|coup\w+|fini avec|veux plus|marre)\b/,
        ),
        either(hasShop, says(/\b(?:abonnement|forfait)\b/)),
      ),
    ),
  },
  {
    intent: 'update_value',
    when: both(
      either(
        hasAccount,
        says(
          /\b(?:placements?|investissements?|actions?|etf|bitcoins?|btc|eth|valeur)\b/,
        ),
      ),
      never(says(/\b(?:connaitre|savoir|totale?)\b/)),
      either(
        told(
          /\b(?:(?:mets|mettre|met|mis|mise) a jour|(?:nouvelle|la) valeur|actualis\w+|corrig\w+|modifi\w+|nouveau solde|j ai (?:achete|vendu)|montant investi)\b/,
        ),
        both(
          hasAmount,
          told(
            /\b(?:vaut|valait|est (?:a|passe|monte|descendu)|maintenant|verse)\b|^(?:mets|passe) (?:mon|ma|le|la|l) .*\ba\b/,
          ),
        ),
      ),
    ),
  },
  {
    // « C’est quoi la catégorie de Lidl ? »: seen on the operations.
    intent: 'search',
    when: both(
      hasShop,
      says(
        /\b(?:c est quoi|quelle est) la categorie\b|\b(?:dans )?quelle categorie (?:est|a)\b/,
      ),
    ),
  },
  {
    intent: 'categorize',
    when: either(
      told(
        /\b(?:class\w+|categoris\w+|tri\w+|rang\w+)\b.*\b(?:operations?|depenses?|achats?|paiements?|transactions?|categorie|en|dans)\b|(?<!\bon )\bregles?\b|\b(?:chang\w+|modifi\w+|cree\w*|ajout\w+|supprim\w+)\b.*\b(?:categorie|tag|etiquette)\b|\bmal class\w+|\bexceptionnel\w*|\bentre mes comptes\b|\b(?:renomme|corrige|decoupe|separe)\b|\bc est (?:toujours|pas)\b|\bc est (?:de la|de l|du|des|une?)\b.*\bpas (?:de la|de l|du|des|une?)\b|\bc etait pas (?:de |d |du |des |une? )/,
      ),
      both(
        hasCategory,
        told(
          /\b(?:mets|met|passe|change|deplace|doit aller)\b.*\b(?:dans|en|vers|la categorie)\b/,
        ),
      ),
    ),
  },
  {
    intent: 'fuel_trip',
    when: both(
      says(
        /\b\d+ (?:km|kilometres?|bornes)\b|\b(?:trajets?|aller retour|kilometres?|kilometre)\b/,
      ),
      never(PAID_TRIP),
    ),
  },
  {
    intent: 'fuel_trip',
    when: either(
      told(/\b(?:not|sais|enregistr|ajout)\w*\b.*\bkilometrages?\b/),
      // « J’ai pris la voiture de Léa ».
      told(
        /\b(?:pris|emprunte|utilise) (?:la|ma|sa|leur) (?:voiture|auto|bagnole|caisse)\b/,
      ),
    ),
  },
]

/** « Je peux me permettre 300 € ? », « note 12 € de parking ». */
const SUMS: readonly Rule[] = [
  {
    intent: 'forecast',
    when: both(
      hasAmount,
      says(
        /\b(?:je peux|puis je|permettre|(?:les|le) moyens?|m offrir|m acheter|ca passe)\b/,
      ),
    ),
  },
  {
    // « Un truc à 19,99 en novembre »: one of a whole month is looked for.
    intent: 'search',
    when: both(
      hasAmount,
      ({ periods }) => ['month', 'year', 'all'].includes(periods[0]?.unit),
      never(says(/\b(?:ajout|not|sais|enregistr)\w*\b/)),
      told(/./),
    ),
  },
  {
    intent: 'add_transaction',
    when: either(
      // « J’ai acheté un truc. », « j’ai payé ça en liquide »
      both(
        ({ asked }) => !asked,
        never(hasPeriod),
        told(
          /\bj ai (?:achete|paye) (?:une?|ca|des|du)\b|\bnoter? (?:ca|ceci)\b/,
        ),
      ),
      both(
        hasAmount,
        never(isStrange),
        told(/./),
        never(
          says(
            /\b(?:cherche\w*|retrouve\w*|trouve\w*|montre\w*|paiements?|virements?|debits?|prelevements?|operations?)\b/,
          ),
        ),
      ),
      told(
        /\b(?:ajout|not|sais|enregistr)\w* (?:un|mon) (?:nouveau )?revenu\b|\b(?:ajout\w+|nouvelle|nouvel|note|noter|sais\w+|enregistr\w+)\b.*\b(?:depenses?|operations?|achats?|paiements?)\b|\bdepenses? .*\ba (?:enregistrer|noter|ajouter)\b/,
      ),
    ),
  },
]

/** What the user wants done, before what they want to know. */
export const DOING: readonly Rule[] = [
  ...TALK,
  ...KEPT,
  ...FILES,
  ...CHANGES,
  ...SUMS,
]
