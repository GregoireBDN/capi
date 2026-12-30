# Phone app: Catégories and Règles

Part of the phone app's doc: [index](../mobile-app.md).

## Catégories, Règles (#1346)

`/categories` and `/rules` (`(menu)/`, parts in `src/categories/`, `src/rules/`), reached from Réglages › « Classement ». They read and write what the web pages do and compute nothing: every word, group and refusal is a rule shared with the web (`@capi/shared/categories`, `rules`, `rule-form`).

- **`/categories`**: « Ajouter une catégorie », then the categories by kind and the archived ones last; a row opens its panel.
- **`/categorie?id=`**, a half panel (no `id`: a new one): the badge with its pencil in the middle of its card over the name, a white card with « Nom » and the colour swatches, the kind (locked once the category is used, `kindLocked`), then « Enregistrer », and under it « Archiver » or « Restaurer » (toast with « Annuler ») beside « Supprimer ». The icon and the delete question are pages of the panel (`PanelPages`): a category in use asks where its operations, rules and budgets go (`describeUsage`, `moveTargets`) before « Déplacer et supprimer ».
- **`/rules`** (`(menu)/rules/index.tsx`, the web's « Mot, flèche, bloc de couleur », #1782): « Nouvelle règle », a white search field, then one row a rule (`rules/RuleRows.tsx`): its word, « 86 fois » over 12 months under it (« Jamais » in amber), its category filling the card's end with its colour made pale (`pale`, the icon in `ink`), the white side entering it as a point (a white square turned 45°); then « À départager » with the count of the rules that overlap, and « Avancé », folded: the order as a `SortList` to drag, and « Réappliquer toutes les règles » after a question.
- **`/rules/overlaps`**, « À départager »: one card an overlap (`rules/Overlap.tsx`), « 86 opérations ont les deux mots » over the two rules side by side; the one that wins is filled with its category's colour and ticked, a tap on the pale one makes it win, then the rules are applied with « Annuler ».
- **`/regle`**, one half panel for the three ways in: `?id=` edits a rule, `?offer=1` starts from the correction's suggestion, nothing starts an empty one. The card holds the label's word and the category; under it the trial on the last 12 months (3 rows then « Voir tout »), the rules it overlaps (« À départager », the page's two tiles), then « Avancé » (rename, account, amount, search, priority, the other account of a transfer, « Active »), each a page of the panel. Saving closes the panel, applies the rule and says how many operations changed, with « Annuler ».
- **Left to the web** (#1346 closes with them listed): a colour outside the swatches (« Autre couleur », #1519: one set on the web is kept); opening a rule from the order list (drag it there, open it from its category above).
