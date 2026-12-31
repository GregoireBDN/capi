import {
  both,
  either,
  hasAccount,
  hasAmount,
  hasCategory,
  hasEnvelope,
  hasPerson,
  hasShop,
  isBroad,
  leaves,
  never,
  type Rule,
  says,
  saysEnvelope,
} from './rule'

/** Money out: « dépensé », « claqué », « le prix de ». */
export const SPENT = leaves(
  /\b(?:depens\w+|fait plaisir|claqu\w+|cout\w+|lach\w+|flamb\w+|cram\w+|craqu\w+|achet\w+|achats?|pay\w+|paie|paies|laiss\w+|sorti\w*|sort|retir\w+|utilise\w*|prix|frais|courses|pleins?|command\w+|passages?|restos?|restaurants?)\b/,
)
/** « La sécu m’a remboursé »: it came in, whoever paid it back. */
export const PAID_BACK = says(
  /\b(?:(?<!\bon )a|ont|ete|est ce que (?:j ai|on a)) (?:bien |deja |ete )*(?:rembourse|recredite)\w*\b/,
)

/** « Ce que j’avais prévu », « sans dépasser »: a cap was set. */
export const PLANNED_FOR = says(
  /\b(?:(?:avais|avait|avions|etait) prevu|m (?:etais|suis) fixee?|objectifs? de (?:depenses?|budget)|sans (?:depasser|exploser|deborder)|debord\w+)\b/,
)
/** « Je peux encore me faire un resto »: how much of it is left. */
const ONE_MORE = says(
  /\bpe(?:ux|ut) (?:on |je )?encore\b|\bencore (?:me |m |nous |se )?(?:faire|payer|offrir|acheter|prendre)\b/,
)

/** The money to come, owed, set aside or capped. */
export const PLANNED: readonly Rule[] = [
  {
    intent: 'owed',
    when: either(
      says(
        /\b(?:(?:me|nous|m|t|lui) (?:doi\w+|devai\w+)|(?:je|j|on) (?:doi[st]|devais)\b|dettes?|creances?|depenses partagees|rembourse (?:tout|partout)|tout rembourse|on me doit|mes potes|a jour avec moi|(?:sa|leur) part|sommes? dues?)/,
      ),
      both(
        hasPerson,
        either(never(SPENT), says(/\b(?:comptes?|ou|reste|encore)\b/)),
      ),
      // « Zoé m’a remboursé ? »: nobody they know, and no shop.
      both(
        PAID_BACK,
        hasShop,
        ({ isShop }) => !isShop,
        // Only a shop or a bank does that: « Zara m’a recrédité ? ».
        never(says(/\brecredite\w*\b/)),
      ),
      says(/\breste a rembourser\b|\bje vais recuperer\b/),
      // « Qui est en retard pour me rembourser », not « qui m’a versé ».
      says(
        /\bqui\b.*\b(?:me |m a (?:pas |jamais |deja )?(?:encore )?)(?:rembours\w+|rendu)\b/,
      ),
      says(
        /^(?:(?:mes|les|avec|et) )*(?:contacts?|amis?|amies?|proches|copains?|copines?)$/,
      ),
    ),
  },
  {
    intent: 'envelopes',
    when: either(
      saysEnvelope,
      // « Des infos sur mon apport », « l’apport immobilier ».
      both(
        hasEnvelope,
        never(hasCategory),
        never(hasAmount),
        either(isBroad, leaves(/^(?:(?:mon|ma|mes|l|le|la|les|#) ?)*$/)),
      ),
      both(
        hasEnvelope,
        never(
          says(
            /\b(?:depens\w+|cout\w+|claqu\w+|lach\w+|flamb\w+|cram\w+|craqu\w+)\b/,
          ),
        ),
        says(
          /\b(?:manque|combien|reste|objectif|projet|ou|avance|assez|reserve|pour)\b/,
        ),
      ),
    ),
  },
  {
    intent: 'forecast',
    when: both(
      says(
        /\b(?:fin (?:du|de|de ce) mois(?! d)|(?<!s est )fini\w* (?:le|ce) mois|va finir|voir venir|(?:vais|va) (?:m |s |nous )?en sortir|(?:doit|doivent) (?:encore )?(?:etre )?(?:debite|preleve|passer|tomber|partir)\w*|(?:vais|va|serai|finir\w*)\b.*\bdans le rouge|previsions?|previsionnel|prevus? (?:au|le|pour)|projection|estimer|final|tenir jusqu|va passer|(?:va|vont)(?: encore)? tomber|prelevements? (?:arrivent|qui arrivent|a venir)|paiements? a venir|quels? prelevements?|(?:vais|va|serai|risque\w*|finir\w*|termin\w+)\b.*\b(?:decouvert|negatif)|une fois tout paye|aurai|aura|restera|dans (?:une|deux|trois|\d+) semaines?)\b/,
      ),
      never(says(/\bbudgets?\b|\bpar jour\b|\bchaque mois\b/)),
    ),
  },
  {
    intent: 'budget',
    when: either(
      PLANNED_FOR,
      both(hasCategory, never(hasAmount), ONE_MORE),
      says(
        /\bbudgets?\b|\b(?:encore|peux) (?:encore )?(?:depenser|aller)\b|\breste (?:combien |quoi )?a (?:depenser|claquer)\b|\b(?:de la marge|large sur|(?:ma|mes) limites?|depassements?|dans les clous|encore droit|droit a (?:encore )?combien|permettre de depenser|j ai prevu)\b|\bcombien par jour\b|\bpar jour jusqu\b/,
      ),
      both(
        hasCategory,
        never(hasAccount),
        says(
          /\b(?:reste|restant|encore (?:de l argent|du budget|de quoi)|assez)\b/,
        ),
        never(says(/\bsalaire\b/)),
      ),
    ),
  },
  {
    intent: 'todo',
    when: says(
      /\b(?:(?:a|reste) (?:faire|verifier|revoir|valider|regler|traiter|ranger|confirmer|classer)|doit etre (?:fait|range|valide|trie)\w*|(?:faut|dois) (?:que je )?(?:fasse|faire) quoi|en attente|cloche|sans categorie|de mon cote|mes taches|ce qu il faut)\b/,
    ),
  },
  {
    intent: 'imports',
    when: either(
      says(
        /\b(?:releves?|importe\w*|imports?|a jour|synchronis\w+|bien connectee)\b/,
      ),
      // « Les chiffres datent de quand ? »
      says(
        /\b(?:chiffres?|donnees|infos?)\b.*\b(?:fraich\w+|recent\w*)\b|\bdat(?:e|es|ent) de quand\b|\bde quand (?:date|datent)\b|\b(?:chiffres?|donnees|infos?|operations)\b.*\bjusqu (?:a|en) (?:quand|quel(?:le)? (?:date|jour|mois))\b/,
      ),
    ),
  },
]
