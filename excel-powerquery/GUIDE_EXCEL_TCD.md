# Guide Express (10 min chrono) — Reporting Excel, Power Query, RECHERCHEX & TCD

Ce guide explique comment reproduire **en 10 minutes** les contrôles du cockpit **QualiMut** directement dans Microsoft Excel à partir des fichiers CSV de `static/data/`, afin d'enregistrer le livrable final **`Reporting_Mutuelle_PowerQuery.xlsx`** dans ce dossier.

> **Prérequis** : Microsoft Excel 365 (Windows ou macOS avec Power Query intégré) et les 5 CSV générés dans `static/data/`.

---

## Étape 1 — Coller les 2 requêtes Power Query M (2 minutes)

1. Ouvrez **Excel** et créez un nouveau classeur vierge. Enregistrez-le immédiatement sous :
   `excel-powerquery/Reporting_Mutuelle_PowerQuery.xlsx`
2. Créez la **Requête n°1 (`Controle_RH_Mutuelle`)** :
   - Menu **Données** → **Obtenir des données** → **À partir d'autres sources** → **Requête vide**.
   - Dans l'éditeur Power Query, cliquez sur **Accueil** → **Éditeur avancé**.
   - Effacez le contenu, copiez-collez intégralement le fichier `01_controle_rh_mutuelle.pq`.
   - Vérifiez la ligne `DossierData = ...` en haut du script pour qu'elle pointe vers votre dossier local `static/data/` (en conservant le `/` ou `\` final).
   - Cliquez sur **OK**, renommez la requête **`Controle_RH_Mutuelle`** dans le volet droit, puis **Fermer et charger** (cela crée l'onglet structuré `Controle_RH_Mutuelle`).
3. Créez la **Requête n°2 (`Audit_Habilitations_IAM`)** :
   - Répétez l'opération (**Données** → **Obtenir des données** → **Requête vide** → **Éditeur avancé**).
   - Collez intégralement le fichier `02_audit_habilitations.pq`, vérifiez `DossierData`, renommez la requête **`Audit_Habilitations_IAM`**, puis **Fermer et charger**.

> **Astuce entretien** : Si de nouveaux CSV mensuels remplacent ceux de `static/data/`, un simple clic sur **Données → Actualiser tout** (`Ctrl+Alt+F5`) relance 100 % des contrôles sans rien recoder.

---

## Étape 2 — Contrôler les prestations avec `RECHERCHEX` / `INDEX-EQUIV` (3 minutes)

1. Importez `static/data/prestations_sante.csv` dans un 3ᵉ onglet nommé **`Prestations_Controle`** :
   - Menu **Données** → **À partir d'un fichier texte/CSV** → sélectionnez `static/data/prestations_sante.csv` (Origine : **65001 : Unicode UTF-8**, Délimiteur : **Virgule**).
   - Cliquez sur **Transformer les données** → vérifiez que `frais_reel`, `remboursement_secu`, `remboursement_mutuelle` sont typés en **Nombre décimal (Paramètres régionaux : Anglais - États-Unis)** afin de convertir correctement le point décimal `.` en virgule `,`, puis **Fermer et charger** (le tableau Excel se nomme `prestations_sante`).
2. Ajoutez **4 colonnes calculées** à droite du tableau `prestations_sante` :

### Colonne H : `Date_Adhesion_Mutuelle`
- **Version Excel 365 (`RECHERCHEX`)** :
  ```excel
  =RECHERCHEX([@[id_adherent]]; Controle_RH_Mutuelle[id_adherent]; Controle_RH_Mutuelle[date_adhesion]; "Introuvable")
  ```
- **Alternative universelle (`INDEX / EQUIV`, compatible Excel 2016/2019)** :
  ```excel
  =SIERREUR(INDEX(Controle_RH_Mutuelle[date_adhesion]; EQUIV([@[id_adherent]]; Controle_RH_Mutuelle[id_adherent]; 0)); "Introuvable")
  ```
*(Appliquez le format de cellule **Date courte** sur cette colonne.)*

### Colonne I : `Controle_Date_Soins`
```excel
=SI([@[Date_Adhesion_Mutuelle]]="Introuvable"; "Anomalie : Adhérent inconnu"; SI([@[date_soins]]<[@[Date_Adhesion_Mutuelle]]; "Anomalie : Soins avant adhésion"; "Conforme"))
```

### Colonne J : `Controle_Plafond_Indemnitaire`
```excel
=SI([@[remboursement_secu]]+[@[remboursement_mutuelle]]>[@[frais_reel]]+0,005; "Anomalie : Sur-remboursement"; "Conforme")
```

### Colonne K : `Montant_Indu_EUR`
```excel
=MAX(0; ARRONDI([@[remboursement_secu]]+[@[remboursement_mutuelle]]-[@[frais_reel]]; 2))
```
*(Appliquez le format **Monétaire €** sur la colonne `Montant_Indu_EUR`.)*

---

## Étape 3 — Créer les 2 Tableaux Croisés Dynamiques (TCD) Comité (3 minutes)

Créez un nouvel onglet **`Synthese_TCD`** en première position du classeur, puis insérez les 2 TCD suivants :

### TCD n°1 — Qualité Référentiel par Entité & Gravité (à partir de `Controle_RH_Mutuelle`)
1. Cliquez dans le tableau **`Controle_RH_Mutuelle`** → **Insertion** → **Tableau croisé dynamique** → Emplacement : `Synthese_TCD!$A$3`.
2. Configurez les champs :
   - **Filtres** : `Statut_Controle` (sélectionnez **`Anomalie`** pour isoler les écarts).
   - **Lignes** : `entite`, puis `Type_Anomalie`.
   - **Colonnes** : `Gravite` (trie : `Critique`, `Majeure`, `Mineure`).
   - **Valeurs** : `Nombre de id_adherent`.
3. Ajoutez un **Segment (Slicer)** : onglet **Analyse du TCD** → **Insérer un segment** → cochez `statut_rh` et `formule`.

### TCD n°2 — Audit des Habilitations & Données de Santé (à partir de `Audit_Habilitations_IAM`)
1. Cliquez dans le tableau **`Audit_Habilitations_IAM`** → **Insertion** → **Tableau croisé dynamique** → Emplacement : `Synthese_TCD!$G$3` (à droite du TCD n°1).
2. Configurez les champs :
   - **Filtres** : `statut_acces` (sélectionnez **`Actif`**).
   - **Lignes** : `outil`, puis `Anomalie_Principale`.
   - **Colonnes** : `Gravite_IAM`.
   - **Valeurs** : `Nombre de matricule`.
3. Ajoutez un **Segment (Slicer)** : cochez `acces_donnees_sante` et `statut_rh` pour isoler en 1 clic les accès aux **Données de Santé (Oui)** détenus par des salariés **Sortis**.

---

## Étape 4 — Finalisation Comité & Enregistrement (2 minutes)

1. Ajoutez en ligne 1 de `Synthese_TCD` un bandeau titre sobre (fond vert BNP `#007348`, texte blanc gras) :
   `QualiMut — Reporting Mensuel Qualité Référentiel & Habilitations (Power Query)`
2. Appliquez une **Mise en forme conditionnelle** légère (barres de données ou nuance rouge pâle sur la colonne `Critique` des deux TCD).
3. Enregistrez le classeur (`Ctrl+S` / `Cmd+S`) sous **`excel-powerquery/Reporting_Mutuelle_PowerQuery.xlsx`**.
4. Vous pouvez désormais ouvrir ce classeur en entretien ou comparer ses chiffres à l'euro et à l'anomalie près avec l'export **« Exporter le Reporting Comité (.xlsx) »** généré directement par l'application web **QualiMut** !
