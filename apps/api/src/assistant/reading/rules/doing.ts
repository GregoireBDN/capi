import {
  both,
  either,
  hasAccount,
  hasAmount,
  hasCategory,
  hasEnvelope,
  hasPerson,
  hasShop,
  never,
  type Rule,
  says,
  told,
} from './rule'

const CLAUDE = says(/\b(?:claude|mcp|connecteur|chatgpt|gemini|ia|skill)\b/)
const STATEMENT = says(
  /\b(?:releves?|csv|exports?|historique (?:binance|de compte))\b/,
)
const PAPER = says(
  /\b(?:factures?|documents?|papiers?|justificatifs?|contrats?|garanties?|fiches? de paie|bulletins?|tickets? de caisse|recu|avis d imposition|pdf)\b/,
)
const ENVELOPE = either(says(/\benveloppes?\b/), hasEnvelope)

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
      /\b(?:claude|conseil\w*|analys\w+|optimis\w+|avis|strategie|tu en penses|penses tu|pourquoi|devrais|vaut mieux|bonne idee|raisonnable|redige|explique moi|gagne assez|une facon de|prepare moi|dans (?:dix|vingt|cinq|\d+) ans|comment (?:je )?(?:reduire|faire (?:des|pour)|depenser moins|economiser|pourrais)|quel placement|compare louer)\b/,
    ),
  },
  {
    intent: 'help',
    when: says(
      /^(?:aide|help|aide moi|bonjour|salut|coucou|hello|merci)$|\b(?:tu (?:sais|peux|pourrais) (?:faire|repondre)|tu sers a|comment (?:tu|ca) marche|(?:utiliser|marche) l assistant|tes (?:fonction\w*|capacites)|t es (?:une|un|qui)|tu es (?:une|un|qui))\b/,
    ),
  },
  {
    // « Supprime ma dernière opération »: on the operation itself.
    intent: 'search',
    when: told(
      /^(?:supprim\w+|efface\w*|modifi\w+)\b.*\b(?:operations?|depenses?|achats?|paiements?|transactions?)\b/,
    ),
  },
  {
    intent: 'out_of_scope',
    when: told(
      /^(?:achete|vends?|commande|appelle|envoie|envoyer|vire|paie|bloque|supprime|passe un ordre|reserve un|fais un virement|raconte|mets de la|joue)\b/,
    ),
  },
]

/** A file, a paper, a page. */
const FILES: readonly Rule[] = [
  {
    intent: 'bank_guide',
    when: both(
      says(/\b(?:releves?|csv|operations|historique|comptes?|exporter)\b/),
      says(
        /\b(?:comment|ou (?:trouver|cliquer)|c est ou|etapes?|mode d emploi|aide pour|procedure|espace client|depuis (?:la|le) \w+|je ne trouve pas|ne propose pas|recuperer mon releve)\b/,
      ),
      never(says(/\bj ai\b/)),
    ),
  },
  {
    intent: 'file_document',
    when: both(
      PAPER,
      never(STATEMENT),
      either(
        told(
          /\b(?:rang\w+|depos\w+|scann\w+|class\w+|stock\w+|gard\w+|archiv\w+|ajout\w+|enregistr\w+|organis\w+|sais\w+|mets|met|mettre|joind\w+|voila|montre|retrouve|mes documents|contrat)\b/,
        ),
        says(/\bou (?:est|sont)\b|\b(?:bulletins?|fiches? de paie)\b/),
      ),
    ),
  },
  {
    intent: 'import_file',
    when: either(
      both(
        STATEMENT,
        told(
          /\b(?:ajout\w+|import(?:e|er|ez)|charg\w+|envoy\w+|depos\w+|mettre|mets|voila|te donner|t envoyer|lis|lire|gliss\w+|telecharge)\b/,
        ),
      ),
      told(
        /^(?:import|importe|importer|recupere|synchronise)\b|\bva chercher\b|\bfichier de ma banque\b|\bmet\w* (?:a jour )?mes comptes\b/,
      ),
    ),
  },
  {
    intent: 'open_page',
    when: told(
      /^(?:ouvr\w+|va (?:sur|dans|a)|aller|emmen\w+|amene\w*|connecter|relier|activer|creer un compte)\b|\bla page\b|\b(?:acceder|acces direct)\b|\bce (?:parametre|reglage)\b/,
    ),
  },
]

/** Set aside, capped, filed, shared: something Capi keeps changes. */
const CHANGES: readonly Rule[] = [
  {
    intent: 'create_envelope',
    when: told(
      /\b(?:cree\w*|nouvelle|fais|ouvre|demarr\w+|commenc\w+)\b.*\benveloppe\b(?!.*\bdans\b)|^une enveloppe\b/,
    ),
  },
  {
    intent: 'add_to_envelope',
    when: both(
      either(ENVELOPE, says(/\b(?:de cote|cagnotte)\b/)),
      either(
        told(
          /\b(?:mets|met|mettre|r?ajout\w+|verse|gliss\w+|transfer\w+|plac\w+|retir\w+|sors|aliment\w+|rang\w+|rempli\w*|reserv\w+|pass\w+)\b/,
        ),
        both(told(/\bdans\b/), hasAmount),
      ),
      never(says(/\bbudget\b|\bde l argent\b/)),
    ),
  },
  {
    intent: 'set_budget',
    when: either(
      told(
        /\b(?:mets|met|mettre|pass\w+|chang\w+|baiss\w+|augment\w+|mont\w+|enlev\w+|fix\w+|defini\w*|modifi\w+|ajust\w+|propos\w+|cree\w*|limit\w+)\b.*\b(?:budgets?|limite|cible)\b|\bbudget\b.*\bpasse a\b|\b(?:limiter|plafonner)\b|\blimite plus\b/,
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
        /\b(?:partag(?:e|er|ez|eons)|divis\w+|moitie|part en deux|coup\w+ en deux|50 50|avance|paye (?:pour|ma part)|pour (?:tout le monde|\w+ et moi))\b/,
      ),
      both(hasAmount, told(/\b(?:me doit|je (?:lui )?dois)\b/)),
    ),
  },
  {
    intent: 'settle_up',
    when: either(
      both(
        hasPerson,
        told(
          /\b(?:rembours\w+|rend\w*|rends?|regle\w*|quittes?|solder|annul\w+|oubli\w+|laisse tomber|payee|sa part|donne)\b/,
        ),
        never(says(/\b(?:doit|dois)\b(?!.*\b(?:oubli|annul))/)),
      ),
      told(
        /\b(?:oublie ce que|annule la dette|m a (?:tout )?(?:rembourse|rendu)|(?:un|de) remboursement (?:pour|a))\b/,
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
        told(/\b(?:arret\w+|annul\w+|stop\w*|suppr\w+|coup\w+|fini avec)\b/),
        either(hasShop, says(/\b(?:abonnement|forfait)\b/)),
      ),
    ),
  },
  {
    intent: 'update_value',
    when: both(
      either(
        hasAccount,
        says(/\b(?:placements?|actions?|etf|bitcoins?|btc|eth|valeur)\b/),
      ),
      either(
        told(
          /\b(?:(?:mets|mettre|met|mis|mise) a jour|(?:nouvelle|la) valeur|actualis\w+|corrig\w+|nouveau solde|j ai (?:achete|vendu)|montant investi)\b/,
        ),
        both(
          hasAmount,
          told(/\b(?:vaut|est (?:a|passe|monte|descendu)|maintenant|verse)\b/),
        ),
      ),
    ),
  },
  {
    intent: 'categorize',
    when: either(
      told(
        /\b(?:class\w+|categoris\w+|tri\w+|rang\w+)\b.*\b(?:operations?|depenses?|achats?|transactions?|categorie|en|dans)\b|\bregles?\b|\bmal class\w+|\bexceptionnel\w*|\bentre mes comptes\b|\b(?:renomme|corrige|decoupe|separe)\b|\bc est (?:toujours|pas)\b/,
      ),
      both(
        hasCategory,
        told(
          /\b(?:mets|met|passe|change|doit aller)\b.*\b(?:dans|en|la categorie)\b/,
        ),
      ),
    ),
  },
  {
    intent: 'fuel_trip',
    when: says(
      /\b\d+ (?:km|kilometres?|bornes)\b|\b(?:trajets?|aller retour|kilometres?|kilometre)\b/,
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
      both(
        hasAmount,
        told(/./),
        never(
          says(
            /\b(?:cherche\w*|retrouve\w*|trouve\w*|montre\w*|paiements?|virements?|virement|operations?)\b/,
          ),
        ),
      ),
      told(
        /\b(?:ajout\w+|nouvelle|nouvel|note|noter|sais\w+|enregistr\w+)\b.*\b(?:depenses?|operations?|achats?|paiements?)\b|\bdepenses? .*\ba (?:enregistrer|noter|ajouter)\b/,
      ),
    ),
  },
]

/** What the user wants done, before what they want to know. */
export const DOING: readonly Rule[] = [...TALK, ...FILES, ...CHANGES, ...SUMS]
