# QualiMut — Cockpit Qualité de Données, Habilitations & DORA

> **Projet portfolio — Candidature stage Data Analyst (Bac+3) | Mutuelle du Groupe BNP Paribas**
> Application web **100 % client-side (0 serveur, 0 €)** permettant d'auditer la qualité inter-fichiers d'un référentiel mutuelle d'entreprise, de piloter la revue trimestrielle des habilitations (RGPD Art. 9) et de qualifier les incidents TIC au regard du règlement européen **DORA**.

---

## Liens rapides

- **Démo en ligne (Vercel)** : `https://qualimut.vercel.app` *(à remplacer après votre premier déploiement Vercel — Mode Démo préchargé en 1 clic)*
- **Procédure opérationnelle (1 page)** : [docs/PROCEDURE_REPORTING_MENSUEL.md](docs/PROCEDURE_REPORTING_MENSUEL.md)
- **Automatisation Excel & Power Query** : [excel-powerquery/GUIDE_EXCEL_TCD.md](excel-powerquery/GUIDE_EXCEL_TCD.md)
- **Générateur de données synthétiques** : [scripts/generate_data.py](scripts/generate_data.py)

> **Confidentialité & RGPD** : Aucune donnée personnelle réelle n'est utilisée dans ce dépôt. Les 5 fichiers CSV présents dans `static/data/` (1 200 salariés/retraités, 1 996 bénéficiaires, 4 520 prestations santé, 1 326 habilitations, 28 incidents TIC) sont entièrement fictifs et générés de manière déterministe (`SEED = 42`).

---

## 1. Problématique métier (Mutuelle d'entreprise)

Au quotidien, une équipe Data & Contrôle Permanent d'une mutuelle d'entreprise doit garantir simultanément :

1. **La fiabilité financière des référentiels et remboursements** : éviter les affiliations en doublon, radier les salariés sortis (tout en préservant les retraités sous régime *Loi Evin*), bloquer les sur-remboursements contraires au principe indemnitaire (`Sécu + Mutuelle ≤ Frais réels`) et les soins antérieurs à la date d'adhésion.
2. **La maîtrise des accès aux données sensibles de santé (IAM & RGPD Art. 9)** : détecter immédiatement les comptes orphelins après un départ RH, appliquer le principe du moindre privilège et assurer la recertification trimestrielle (`≤ 90 jours`) des droits.
3. **La résilience opérationnelle numérique (règlement européen DORA)** : qualifier objectivement les incidents TIC (*Majeur* vs *Mineur*), suivre le respect du **RTO**, anticiper les **3 jalons de notification ACPR** (`T+4h`, `T+72h`, `T+30j`) et mesurer le risque de concentration sur les prestataires TIC externes.

---

## 2. Architecture technique

```mermaid
flowchart LR
    Py["scripts/generate_data.py\n(Python 3, seed=42)"] --> CSV["static/data/*.csv\n(5 tables, ~653 Ko)"]
    UserCSV["Import local navigateur\n(File.text(), 0 serveur)"] --> Parser["src/lib/engine/csvParser.ts"]
    CSV --> Parser
    Parser --> Store["Store réactif Svelte 5\n($state / $derived)"]
    Store --> DQ["dataQuality.ts\n(Score DAMA /100)"]
    Store --> IAM["accessAudit.ts\n(IAM & RGPD 90j)"]
    Store --> DORA["doraEngine.ts\n(Seuils, RTO & ACPR)"]
    DQ & IAM & DORA --> UI["Cockpit SvelteKit 2\n(/, /qualite, /habilitations, /dora)"]
    DQ & IAM & DORA --> XLSX["Export Comité .xlsx\n(SheetJS — 4 onglets)"]
    CSV --> PQ["Excel + Power Query M\n(excel-powerquery/*.pq)"]
```

**Stack imposée & choix d'ingénierie :**
- **Frontend** : SvelteKit 2 + Svelte 5 (Runes uniquement : `$state`, `$derived`, `$props`, `$effect`), TypeScript strict (`noUncheckedIndexedAccess`), Tailwind CSS v4 (Dark Mode par défaut + Light Mode persistant).
- **Data Viz** : `Chart.js` (composant réactif `<ChartCanvas />` synchronisé avec le thème et les filtres).
- **Moteur métier pur** : fonctions TypeScript sans dépendance DOM (`src/lib/engine/`), testées en quelques millisecondes avec **Vitest** (`21/21` tests unitaires et d'intégration passants).
- **Export & BI** : **SheetJS (`xlsx`)** chargé à la demande (*lazy import*) + requêtes **Power Query (langage M)** reproductibles dans Microsoft Excel.
- **Déploiement** : `@sveltejs/adapter-static` → hébergement statique Vercel (zéro backend, zéro coût).

---

## 3. Fonctionnalités clés du cockpit

| Route | Écran | Ce que permet l'interface |
| :--- | :--- | :--- |
| `/` | **Synthèse Exécutive** | Bento Grid KPIs (Score Qualité `/100` + 4 piliers DAMA, anomalies critiques & indu estimé en €, conformité IAM, incidents majeurs DORA) et 3 graphiques Chart.js. |
| `/qualite` | **Qualité Référentiel** | Filtres combinables (gravité, dimension, code règle), recherche instantanée et vue **Maître-Détail** comparant côte à côte la fiche SIRH, la fiche Mutuelle et le décompte de prestation. |
| `/habilitations` | **Revue des Droits (IAM)** | Campagne interactive de recertification : *Révoquer*, *Retirer Santé*, *Valider 90j* (individuellement ou en lot) avec recalcul instantané du taux de conformité IAM. |
| `/dora` | **Pilotage DORA** | Simulateur interactif de seuils DORA (durée, adhérents impactés, RTO, perte de données), vue d'exposition par prestataire TIC et calendrier légal ACPR (`T+4h`, `T+72h`, `T+30j`). |
| *En-tête global* | **Mode Discrétion RGPD & Import/Export** | Anonymisation instantanée des noms et NIR à l'écran et dans les exports, import local de nouveaux CSV et bouton **« Exporter le Reporting Comité (.xlsx) »** (4 onglets). |

---

## 4. Catalogue des règles de qualité & conformité

### Qualité de données inter-fichiers (`src/lib/engine/dataQuality.ts`)

| Code | Dimension DAMA | Gravité | Périmètre | Règle contrôlée |
| :--- | :--- | :--- | :--- | :--- |
| `DQ_COMP_01` | Complétude | Majeure | Mutuelle | NIR masqué obligatoire pour la télétransmission NOEMIE. |
| `DQ_COMP_02` | Complétude | Majeure | Mutuelle | Champs contractuels obligatoires (`matricule`, `date_adhesion`, `formule`). |
| `DQ_COMP_03` | Complétude | Mineure | RH | `date_sortie` obligatoire pour tout statut `Sorti` ou `Retraité`. |
| `DQ_COMP_04` | Complétude | Majeure | Mutuelle | `id_ouvrant_droit` obligatoire pour un `AyantDroit`. |
| `DQ_UNIC_01` | Unicité | Majeure | Mutuelle | Un seul contrat `OuvrantDroit` actif par matricule / unicité du NIR valide. |
| `DQ_UNIC_02` | Unicité | Critique | Prestations | Non-duplication des soins (`id_adherent + date_soins + acte + frais_reel`). |
| `DQ_VAL_01` | Validité | Mineure | Mutuelle | Format réglementaire du NIR masqué (`[1\|2] AA MM DD *** *** CC`). |
| `DQ_VAL_02` | Validité | Critique | Prestations | Principe indemnitaire : `remboursement_secu + remboursement_mutuelle ≤ frais_reel` (tolérance `0,005 €`). |
| `DQ_COH_01` | Cohérence | Critique | RH ↔ Mutuelle | Salarié `Sorti` encore `Actif` en mutuelle (les `Retraité` *Loi Evin* sont exclus). |
| `DQ_COH_02` | Cohérence | Majeure | Mutuelle | `AyantDroit` pointant vers un `id_ouvrant_droit` inexistant. |
| `DQ_COH_03` | Cohérence | Majeure | Mutuelle | `AyantDroit` actif rattaché à un `OuvrantDroit` radié. |
| `DQ_COH_04` | Cohérence | Majeure | Mutuelle ↔ Soins | Date de soins antérieure à la date d'adhésion. |
| `DQ_COH_05` | Cohérence | Majeure | Inter-fichiers | Clé étrangère introuvable (`matricule` ou `id_adherent` inconnu). |

### Audit des habilitations (`src/lib/engine/accessAudit.ts`)

| Code | Gravité | Règle contrôlée |
| :--- | :--- | :--- |
| `HAB_ORPH_SORTI` | Critique | Compte applicatif `Actif` appartenant à un collaborateur `Sorti` ou `Retraité`. |
| `HAB_ORPH_INCONNU` | Critique | Compte applicatif `Actif` dont le matricule est absent du SIRH. |
| `HAB_SANTE_EXCESSIF` | Critique | Accès actif aux données de santé (`Oui`) attribué à un rôle non autorisé (RGPD Art. 9). |
| `HAB_REVUE_ECHUE` | Majeure / Mineure | Dernière revue de droits absente ou `> 90 jours` (*Majeure* si accès santé). |
| `HAB_DOUBLON` | Mineure | Doublon exact d'habilitation active (`matricule`, `outil`, `role`). |

### Qualification & résilience DORA (`src/lib/engine/doraEngine.ts`)

- **Seuils par défaut (paramétrables en direct)** : durée `≥ 120 min`, adhérents impactés `≥ 200`, ou `perte_donnees = Oui`.
- **RTO cible** : `120 min` par défaut, avec calcul du taux de respect global et par prestataire TIC.
- **Échéances légales ACPR** (incidents majeurs) : notification initiale **`T+4h`**, rapport intermédiaire **`T+72h`**, rapport final (RCA) **`T+30j`**.

---

## 5. Captures d'écran à prévoir (pour finaliser le portfolio GitHub)

Enregistrez vos captures dans un dossier `docs/screenshots/` puis décommentez les balises ci-dessous :

- `docs/screenshots/01-synthese-dark.png` : Tableau de bord Synthèse `/` (Dark Mode, KPIs + 3 graphiques Chart.js).
- `docs/screenshots/02-qualite-detail.png` : Page `/qualite` montrant le rapprochement côte à côte SIRH vs Mutuelle sur un salarié sorti encore actif.
- `docs/screenshots/03-habilitations-rgpd.png` : Page `/habilitations` avec le **Mode Discrétion RGPD activé** et la simulation de révocation des comptes orphelins.
- `docs/screenshots/04-dora-calendrier.png` : Page `/dora` avec le simulateur de seuils et le calendrier des notifications ACPR.
- `docs/screenshots/05-excel-tcd.png` : Onglet `Synthese_TCD` du classeur `Reporting_Mutuelle_PowerQuery.xlsx`.

---

## 6. Installation, tests & déploiement

```bash
# 1. Installer les dépendances
npm install

# 2. (Optionnel) Régénérer le jeu de données synthétique
python3 scripts/generate_data.py

# 3. Lancer la suite de tests Vitest (21 tests)
npm run test

# 4. Vérifier le typage strict Svelte 5 / TypeScript
npm run check

# 5. Lancer en local ou compiler en statique
npm run dev
npm run build
```

**Déploiement en 1 clic sur Vercel** : le fichier [vercel.json](vercel.json) et `@sveltejs/adapter-static` sont déjà configurés (`npm run build` → dossier `build/`). Il suffit d'importer le dépôt GitHub sur [vercel.com/new](https://vercel.com/new) et de cliquer sur **Deploy** (aucune variable d'environnement requise).
