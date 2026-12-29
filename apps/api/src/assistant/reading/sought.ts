import { foldForMatch } from '#/common/fold-for-match'

/** Every word of a question that is not what it looks for. */
const ASIDE = new Set(
  (
    'a ai aie ait ci afficher affiche alors apres argent as au aujourd aux avant ' +
    'avec avoir avons bien bonjour c ca capi ce cela ces cet cette chez ' +
    'cherche chercher combien comment compte comptes cout coute coutent d dans ' +
    'de depense depenses depenser depuis derniere dernieres dernier derniers ' +
    'des dis dire donc donne donner du elle en encore entre est et etait ete ' +
    'etre eu euro euros exactement fait faire fais faites fois gagne gagner ' +
    'gros grosse grosses hier hui il ils j jai je jour jours l la le les ' +
    'leur liste lister m ma me mes moi mois mon montant montre montrer ' +
    'montrez moyenne n ne nos notre nous on operation operations ou par ' +
    'paie paiement paiements passe passee paye payee payes payer pendant ' +
    'peu peux peut plus pour pouvez pourriez pourrais prelevement ' +
    'prelevements precedent precedente qu quand que quel quelle quelles quels ' +
    'qui quoi recherche rechercher recu recus recue rentre rentree rentrees ' +
    'retrouve retrouver revenu revenus s sa sais semaine semaines ses si somme ' +
    'son sont sorti sortie sorties stp suis sur svp t ta tes tous tout toute ' +
    'toutes total totaux touche toucher transaction transactions trimestre ' +
    'trouve trouver tu un une voir vois veux voudrais vous vraiment y week ' +
    'weekend end an ans annee annees mouvement mouvements achat achats ' +
    'balles graphique graphe courbe claque claquer passes ligne lignes argents ' +
    'janvier fevrier mars avril mai juin juillet aout septembre octobre ' +
    'novembre decembre lundi mardi mercredi jeudi vendredi samedi dimanche ' +
    'midi matin soir soiree reste restant rester restait restera ' +
    'part partent partir fric thune sous oseille detail details cher ' +
    'chere categorie categories mis mettre evolution camembert ' +
    'repartition classement top augmente augmentation baisse achete ' +
    'acheter achetes truc trucs facture factures arrive arrivee alle ' +
    'allee reconnais connaitre connais moyen moyens indiquer indique ' +
    'encaisse encaisser regarde regarder balance balancer recapitulatif ' +
    'recap besoin vite verifier verifie aimerais aimerait souhaite ' +
    'souhaiterais specifique historique recent recente recents recentes ' +
    'depot depots entree entrees financiere financieres financier ' +
    'fournir fourni merci net nette brut mensuel mensuels mensuelle ' +
    'attente point faut va vais vont analyser analyse actuel actuels ' +
    'actuelle actuelles he hey ho putain merde mec bref aller bilan ' +
    'resume resumer debit debits credit credits sommes chiffre chiffres ' +
    'donnees infos info savoir sache vu vue juste simplement environ ' +
    'presque deja maintenant recemment dernierement chaque ensemble ' +
    'autre autres pareil meme fin debut milieu combiens quelque ' +
    'quelques certains certaines voila voici petit petite grand grande ' +
    'beaucoup trop assez bcp combi'
  ).split(' '),
)

/** Common words: never a name, whatever they look like (« reste », « resto »). */
export function isAside(folded: string): boolean {
  return folded.split(' ').every((word) => ASIDE.has(word))
}

/**
 * The shop or the words a question looks for (« chez Biocoop », « retrouve
 * le virement de Léa »), as they were typed; `null` when it names none.
 */
export function readSought(question: string): string | null {
  const words = question
    .replace(/[’']/g, ' ')
    .split(/[\s,;:!?().«»"]+/)
    .filter((word) => {
      const folded = foldForMatch(word)
      return folded !== '' && !/\d/.test(folded) && !isAside(folded)
    })
  return words.length > 0 ? words.join(' ') : null
}
