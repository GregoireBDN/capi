# Installer Capi (guide pour un testeur invité)

> À envoyer **après la mise en ligne publique** (#579), jamais avant : d'ici là, Capi ne répond que sur le réseau privé de l'administrateur.

Ce guide accompagne l'email **« Invitation à essayer Capi »**, qui a deux boutons : installer l'app, puis créer votre compte. Si vous avez reçu un lien par message, sa page a les mêmes deux boutons, et vous y tapez votre email. Comptez cinq minutes, sur votre iPhone. **Tant que l'app n'est pas installable** (« L'app iPhone arrive bientôt »), l'email n'a qu'un bouton, « Créer mon compte sur le site » : passez directement à l'étape 3.

Avant d'importer quoi que ce soit, lisez dans l'app **Réglages › Confidentialité** : où sont vos données, qui peut les lire, combien de temps elles restent.

## 1. Installer l'app

1. Installez **TestFlight** depuis l'App Store : c'est l'app d'Apple pour essayer une app avant sa sortie.
2. Dans l'email, touchez **« Installer l'app »** : TestFlight s'ouvre sur Capi. Touchez **Accepter**, puis **Installer**.

## 2. Créer votre compte

1. Une fois l'app installée, revenez à l'email et touchez **« Créer mon compte »** : Capi s'ouvre. Le lien sert une seule fois, pendant 7 jours.
2. Votre email est déjà rempli. Choisissez un **mot de passe** de 12 caractères ou plus.

**Le site s'ouvre à la place de l'app ?** N'y créez pas votre compte avec Face ID : l'app demande un mot de passe. Dans l'email, gardez le doigt sur le lien, copiez-le, puis dans Capi : **« J'ai une invitation »**, et collez-le.

## 3. Sans iPhone

Ouvrez le lien d'invitation dans le navigateur : le site fait la même chose que l'app.

## 4. Importer un premier relevé

**Relevés** › importez l'export CSV de votre banque. Rien n'est enregistré avant « Valider l'import ».

## 5. Brancher Claude (facultatif)

Dans **Menu › Assistants** : le serveur MCP local ou le connecteur, et le Skill « Capi » à télécharger. Ce que Claude lit de vos comptes passe alors par Anthropic ; sans ce branchement, rien ne sort du serveur.

## Partir

- **Réglages › Mes données** : téléchargez tout dans un zip.
- **Réglages › Compte › Supprimer le compte** : trois étapes (ce qui sera effacé, Face ID ou mot de passe, taper SUPPRIMER). Les sauvegardes en gardent une copie jusqu'à la fin de leur durée de conservation (indiquée dans « Confidentialité »).
- Une question : écrivez à la personne qui vous a invité.
