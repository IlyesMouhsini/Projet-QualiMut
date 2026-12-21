# Procédure Opérationnelle — Reporting Mensuel Qualité, Habilitations & DORA

| Référence | Version | Fréquence | Propriétaire | Destinataires |
| :--- | :--- | :--- | :--- | :--- |
| `PROC-QM-001` | `1.0` | Mensuelle (J+3 ouvrés) | Data Analyst / Contrôle Permanent | Direction Mutuelle, RH, RSSI / IAM, Risques & Conformité |

> **Objet** : Standardiser et documenter la chaîne de contrôle mensuelle **QualiMut** (Web & Excel Power Query) afin d'assurer la traçabilité des anomalies référentiel, la recertification des accès aux données de santé et le suivi des incidents TIC soumis au règlement **DORA**.

---

## 1. Dictionnaire de données (5 extractions sources UTF-8)

| Fichier CSV | Clé primaire | Clés de jointure | Champs critiques contrôlés |
| :--- | :--- | :--- | :--- |
| `rh_effectifs.csv` | `matricule` | — (table maître) | `statut_rh` (`Actif` / `Sorti` / `Retraité`), `date_entree`, `date_sortie`, `entite` |
| `mutuelle_adherents.csv` | `id_adherent` | `matricule` → RH<br>`id_ouvrant_droit` → `id_adherent` | `nir_masque` (format INSEE masqué), `type_beneficiaire`, `statut_mutuelle`, `date_adhesion`, `formule` |
| `prestations_sante.csv` | `id_prestation` | `id_adherent` → Mutuelle | `date_soins`, `acte`, `frais_reel`, `remboursement_secu`, `remboursement_mutuelle` |
| `habilitations.csv` | `(matricule, outil, role)` | `matricule` → RH | `acces_donnees_sante` (`Oui`/`Non`), `date_attribution`, `derniere_revue`, `statut_acces` |
| `incidents_dora.csv` | `id_incident` | — (registre TIC) | `date_debut`, `duree_minutes`, `service_impacte`, `prestataire_tic`, `adherents_impactes`, `perte_donnees`, `statut` |

---

## 2. Fréquence des contrôles & responsabilités

| Domaine | Contrôle exécuté | Fréquence | Seuil d'alerte | Responsable action |
| :--- | :--- | :--- | :--- | :--- |
| **Qualité RH ↔ Mutuelle** | Salariés sortis encore actifs (hors *Loi Evin*), ayants droit orphelins, doublons d'affiliation | **Mensuelle** (J+3) | `> 0` anomalie critique | Gestion Adhésions / SIRH |
| **Prestations Santé** | Doublons de décomptes, sur-remboursements (`Sécu + Mut > Frais`), soins avant adhésion | **Mensuelle** (J+3) | Tout indu `> 0 €` | Pôle Prestations & Recouvrement |
| **Format & Complétude** | NIR absents ou mal formatés, dates de sortie RH manquantes | **Mensuelle** | Taux validité `< 98 %` | Data Steward Référentiel |
| **Habilitations (IAM)** | Comptes orphelins (sortis ou hors SIRH) & accès excessifs aux données de santé (RGPD Art. 9) | **Mensuelle** (hebdomadaire sur départs) | `0` toléré | Équipe IAM / RSSI |
| **Recertification Droits** | Revue des accès actifs (`derniere_revue ≤ 90 jours`) | **Trimestrielle** (90j) | Taux conformité `< 95 %` | Managers opérationnels |
| **Résilience DORA** | Qualification Majeur/Mineur, respect RTO, suivi notifications ACPR & risque tiers TIC | **Fil de l'eau** + revue **Mensuelle** | `≥ 120 min`, `≥ 200 adh.`, ou perte de données | Responsable Risques / RSSI |

---

## 3. Circuit de validation des habilitations (Workflow trimestriel)

1. **Extraction & Détection (`J+1` à `J+2`)** : Le Data Analyst charge `rh_effectifs.csv` et `habilitations.csv` dans **QualiMut** (ou actualise la requête Power Query `02_audit_habilitations.pq`).
2. **Triage des priorités (`J+3`)** :
   - **Priorité 1 — Critique** : comptes orphelins (`HAB_ORPH_SORTI`, `HAB_ORPH_INCONNU`) et accès excessifs données de santé (`HAB_SANTE_EXCESSIF`).
   - **Priorité 2 — Majeure/Mineure** : revues échues (`> 90j`) et doublons d'accès.
3. **Décision métier (`J+4` à `J+7`)** : Chaque manager statue dans le workflow de revue : *Révoquer*, *Retirer le périmètre Données Santé* ou *Maintenir & Recertifier pour 90 jours* (avec justification écrite).
4. **Exécution IT & Preuve d'audit (`J+8` à `J+10`)** : L'équipe IAM applique les révocations dans les outils cibles. L'onglet **`Revue_Habilitations`** du classeur comité est archivé comme **piste d'audit** (*Audit Trail*).

---

## 4. Procédure pas-à-pas de mise à jour du reporting mensuel

1. **Déposer les extractions** du mois clos (au format CSV UTF-8, sans renommer les en-têtes) dans le répertoire local sécurisé.
2. **Actualiser le cockpit Web QualiMut** : cliquer sur **« Importer mes CSV »** dans l'en-tête (traitement 100 % local navigateur, aucune transmission réseau).
3. **Contrôler les 3 onglets opérationnels** :
   - `/qualite` : isoler les écarts critiques et vérifier l'indu prestations estimé (€).
   - `/habilitations` : simuler l'atterrissage du taux de conformité IAM après traitement des urgences.
   - `/dora` : vérifier qu'aucun incident majeur n'est en attente de notification ACPR (`T+4h`, `T+72h`, `T+30j`).
4. **Générer le support Comité** : activer le **Mode Discrétion RGPD** si le support est diffusé hors périmètre habilité, puis cliquer sur **« Exporter le Reporting Comité (.xlsx) »** (4 onglets : `Synthese_KPIs`, `Anomalies_Referentiel`, `Revue_Habilitations`, `Registre_DORA`).
5. **Réconcilier avec Excel Power Query** *(optionnel / contrôle croisé)* : ouvrir `excel-powerquery/Reporting_Mutuelle_PowerQuery.xlsx` → **Données → Actualiser tout**, vérifier l'alignement des compteurs TCD avec le cockpit Web.
6. **Archiver & diffuser** : nommer le livrable `QualiMut_Reporting_Comite_AAAA-MM.xlsx`, le déposer dans l'espace sécurisé Comité et envoyer la synthèse des 4 KPIs clés aux sponsors métiers.
