# Phone app: Catégories and Règles

Part of the phone app's doc: [index](../mobile-app.md).

## Catégories, Règles (#1346)

`/categories` and `/rules` (`(menu)/`, parts in `src/categories/`, `src/rules/`), reached from Réglages › « Classement ». They read and write what the web pages do and compute nothing: every word, group and refusal is a rule shared with the web (`@capi/shared/categories`, `rules`, `rule-form`).

- **`/categories`**: « Ajouter une catégorie », then the categories by kind and the archived ones last; a row opens its panel.
- **`/categorie?id=`**, a half panel (no `id`: a new one): the badge with its pencil in the middle of its card over the name, a white card with « Nom » and the colour swatches, the kind (locked once the category is used, `kindLocked`), then « Enregistrer », and under it « Archiver » or « Restaurer » (toast with « Annuler ») beside « Supprimer ». The icon and the delete question are pages of the panel (`PanelPages`): a category in use asks where its operations, rules and budgets go (`describeUsage`, `moveTargets`) before « Déplacer et supprimer ».
- **`/rules`**: « Nouvelle règle », the rules that overlap (« Se recouvrent », « Faire gagner » moves the losing rule first), the rules by category with what each caught in 12 months (0 in amber), then « Ordre d’évaluation », folded: a `SortList` to drag, and « Réappliquer toutes les règles » after a question.
- **`/regle`**, one half panel for the three ways in: `?id=` edits a rule, `?offer=1` starts from the correction's suggestion, nothing starts an empty one. The card holds the label's word and the category; under it the trial on the last 12 months (3 rows then « Voir tout »), the rules it overlaps, then « Avancé » (rename, account, amount, search, priority, the other account of a transfer, « Active »), each a page of the panel. Saving closes the panel, applies the rule and says how many operations changed, with « Annuler ».
- **Left to the web** (#1346 closes with them listed): a colour outside the swatches (« Autre couleur », #1519: one set on the web is kept); opening a rule from the order list (drag it there, open it from its category above).
