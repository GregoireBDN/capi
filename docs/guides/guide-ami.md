# Installer Capi (guide pour un ami invité)

Ce guide est à envoyer avec l'invitation (#552). Il suppose un téléphone qui n'a jamais rejoint le réseau privé de l'administrateur. Comptez dix minutes.

Avant d'importer quoi que ce soit, lisez dans l'app **Réglages › Vos données ici** : où sont vos données, qui peut les lire, combien de temps elles restent.

## 1. Installer Tailscale

Capi n'est pas sur Internet : on l'atteint par un réseau privé, Tailscale.

1. Installez **Tailscale** depuis l'App Store ou le Play Store.
2. Créez un compte (Google, Apple ou Microsoft suffit).
3. Ouvrez le lien de partage que l'administrateur vous a envoyé et **acceptez le partage**. Vous ne voyez que Capi, rien d'autre de son réseau.
4. Laissez Tailscale **activé** : sans lui, Capi ne répond pas.

## 2. Créer votre compte

1. Ouvrez le **lien d'invitation** reçu par email, dans Safari (iPhone) ou Chrome (Android). Il ne sert qu'une fois.
2. Votre email est déjà rempli. Touchez **« Créer avec Face ID »** (une passkey : rien à retenir). Sans Face ID ou empreinte, choisissez « Avec un mot de passe ».

## 3. Installer l'app

1. Capi propose de s'installer : acceptez.
2. Sinon, sur iPhone : bouton **Partager** › **Sur l'écran d'accueil**. Sur Android : menu **⋮** › **Installer l'application**.
3. Ouvrez Capi depuis son icône, plus depuis le navigateur.

## 4. Importer un premier relevé

**Relevés** › importez l'export CSV de votre banque. Rien n'est enregistré avant « Valider l'import ».

## 5. Brancher Claude (facultatif)

Dans **Réglages › Claude et accès** : le serveur MCP local ou le connecteur, et le Skill « Capi » à télécharger. Ce que Claude lit de vos comptes passe alors par Anthropic ; sans ce branchement, rien ne sort du serveur.

## Partir

- **Réglages › Mes données** : téléchargez tout dans un zip.
- **Réglages › Compte › Supprimer le compte** : trois étapes (ce qui sera effacé, Face ID ou mot de passe, taper SUPPRIMER). Les sauvegardes en gardent une copie jusqu'à la fin de leur durée de conservation (indiquée dans « Vos données ici »).
- Une question : écrivez à la personne qui vous a invité.
