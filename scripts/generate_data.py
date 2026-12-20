#!/usr/bin/env python3
"""
Générateur de données synthétiques pour le projet QualiMut
(Cockpit Qualité de Données, Habilitations & DORA).

Aucune donnée personnelle réelle : toutes les valeurs sont fictives
et générées de manière déterministe (graine fixe = 42).

Fichiers produits dans static/data/ :
1. rh_effectifs.csv
2. mutuelle_adherents.csv
3. prestations_sante.csv
4. habilitations.csv
5. incidents_dora.csv
"""

from __future__ import annotations

import csv
import random
from datetime import date, datetime, timedelta
from pathlib import Path

SEED = 42
NB_SALARIES = 1200
NB_PRESTATIONS_BASE = 4500
REFERENCE_DATE = date(2026, 12, 20)

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_DIR = ROOT_DIR / "static" / "data"

PRENOMS = [
    "Camille", "Thomas", "Léa", "Lucas", "Chloé", "Hugo", "Manon", "Louis",
    "Emma", "Jules", "Inès", "Gabriel", "Sarah", "Arthur", "Clara", "Léo",
    "Jade", "Raphaël", "Zoé", "Nathan", "Louise", "Enzo", "Alice", "Adam",
    "Juliette", "Sacha", "Lina", "Théo", "Romane", "Maxime", "Ambre", "Mathis",
    "Pauline", "Antoine", "Margaux", "Alexandre", "Sophie", "Nicolas", "Claire",
    "Julien", "Aurélie", "Vincent", "Hélène", "Sébastien", "Nadia", "Youssef",
    "Karim", "Fatima", "Mehdi", "Sabrina", "Olivier", "Céline", "Benoît", "Élodie",
    "Frédéric", "Valérie", "Laurent", "Isabelle", "Christophe", "Nathalie",
    "Stéphane", "Sandrine", "Philippe", "Véronique", "Éric", "Catherine",
]

NOMS = [
    "Martin", "Bernard", "Thomas", "Petit", "Robert", "Richard", "Durand",
    "Dubois", "Moreau", "Laurent", "Simon", "Michel", "Lefebvre", "Leroy",
    "Roux", "David", "Bertrand", "Morel", "Fournier", "Girard", "Bonnet",
    "Dupont", "Lambert", "Fontaine", "Rousseau", "Vincent", "Muller", "Lefevre",
    "Faure", "Andre", "Mercier", "Blanc", "Guerin", "Boyer", "Garnier",
    "Chevalier", "Francois", "Legrand", "Gauthier", "Garcia", "Perrin", "Robin",
    "Clement", "Morin", "Nicolas", "Henry", "Roussel", "Mathieu", "Gautier",
    "Masson", "Marchand", "Duval", "Denis", "Dumont", "Marie", "Lemaire",
    "Noel", "Meyer", "Dufour", "Meunier", "Brun", "Blanchard", "Giraud",
    "Benali", "Haddad", "Mansouri", "Diallo", "Ndiaye", "Nguyen", "Tran",
]

ENTITES = [
    "Banque de Détail",
    "Banque Privée",
    "IT & Digital",
    "Fonctions Centrales",
    "Gestion d'Actifs",
    "Risques & Conformité",
    "Relation Client",
    "Finance & Comptabilité",
]

FORMULES = ["Essentielle", "Confort", "Premium"]

ACTES_CONFIG = [
    ("Consultation généraliste", 26.50, 35.00, 0.70, 0.30),
    ("Consultation spécialiste", 50.00, 95.00, 0.60, 0.35),
    ("Pharmacie", 12.00, 85.00, 0.65, 0.30),
    ("Analyses biologiques", 20.00, 90.00, 0.60, 0.38),
    ("Imagerie médicale", 45.00, 180.00, 0.65, 0.32),
    ("Kinésithérapie", 18.00, 45.00, 0.60, 0.35),
    ("Dentaire - Soins", 30.00, 120.00, 0.60, 0.35),
    ("Dentaire - Prothèse", 280.00, 950.00, 0.25, 0.55),
    ("Optique - Verres & Monture", 180.00, 620.00, 0.10, 0.65),
    ("Hospitalisation", 250.00, 1800.00, 0.80, 0.18),
]

OUTILS_SANTE = [
    "SI_Gestion_Mutuelle",
    "Portail_Prestations_Sante",
    "Entrepot_Donnees_Sante",
    "GED_Justificatifs_Medicaux",
]

OUTILS_NON_SANTE = [
    "ERP_Finance",
    "Outil_RH_Paie",
    "CRM_Relation_Adherents",
    "BI_Pilotage_Commercial",
]

ROLES_SANTE_LEGITIMES = [
    "Gestionnaire Prestations",
    "Médecin Conseil",
    "Chargé Relation Adhérents",
    "Analyste Data Santé",
    "Auditeur Interne",
]

ROLES_NON_SANTE = [
    "Comptable",
    "Assistant RH",
    "Commercial",
    "Stagiaire Communication",
    "Consultant Externe",
    "Chargé Marketing",
    "Administrateur Réseau",
]

SERVICES_DORA = [
    "Portail Adhérents",
    "Télétransmission NOEMIE",
    "Paiement Prestations",
    "API Tiers Payant",
    "Espace Gestionnaires",
    "Authentification SSO",
    "Messagerie Adhérents",
]

PRESTATAIRES_TIC = [
    "Interne",
    "CloudHealth SaaS",
    "TeleTrans Core",
    "SecurID Connect",
    "PayMut Systems",
    "DataLake Corp",
]


def random_date(rng: random.Random, start: date, end: date) -> date:
    if end <= start:
        return start
    delta = (end - start).days
    return start + timedelta(days=rng.randint(0, delta))


def generate_valid_nir_masque(rng: random.Random) -> str:
    sexe = rng.choice(["1", "2"])
    annee = f"{rng.randint(50, 99):02d}" if rng.random() < 0.72 else f"{rng.randint(0, 18):02d}"
    mois = f"{rng.randint(1, 12):02d}"
    dept = f"{rng.randint(1, 95):02d}"
    cle = f"{rng.randint(1, 97):02d}"
    return f"{sexe} {annee} {mois} {dept} *** *** {cle}"


def generate_malformed_nir(rng: random.Random) -> str:
    pattern = rng.choice([
        "bad_prefix",
        "bad_month",
        "alpha",
        "truncated",
        "empty",
    ])
    if pattern == "bad_prefix":
        return f"9 {rng.randint(60, 99):02d} {rng.randint(1, 12):02d} 75 *** *** 12"
    if pattern == "bad_month":
        return f"{rng.choice(['1', '2'])} {rng.randint(65, 99):02d} {rng.choice(['00', '13', '19'])} 75 *** *** 34"
    if pattern == "alpha":
        return f"{rng.choice(['1', '2'])} 85 04 XX *** *** AB"
    if pattern == "truncated":
        return f"{rng.choice(['1', '2'])} 90 07 69 ***"
    return ""


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def generate_rh_effectifs(rng: random.Random) -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    for i in range(1, NB_SALARIES + 1):
        matricule = f"EMP{i:04d}"
        prenom = rng.choice(PRENOMS)
        nom = rng.choice(NOMS).upper()
        p = rng.random()
        if p < 0.78:
            statut_rh = "Actif"
            date_entree = random_date(rng, date(1998, 1, 1), date(2026, 9, 15))
            date_sortie = ""
        elif p < 0.90:
            statut_rh = "Sorti"
            date_entree = random_date(rng, date(2010, 1, 1), date(2024, 12, 31))
            min_sortie = max(date_entree + timedelta(days=180), date(2023, 1, 1))
            date_sortie = random_date(rng, min_sortie, REFERENCE_DATE - timedelta(days=45)).isoformat()
        else:
            statut_rh = "Retraité"
            date_entree = random_date(rng, date(1984, 1, 1), date(2005, 12, 31))
            date_sortie = random_date(rng, date(2020, 1, 1), REFERENCE_DATE - timedelta(days=30)).isoformat()

        rows.append({
            "matricule": matricule,
            "nom": nom,
            "prenom": prenom,
            "statut_rh": statut_rh,
            "date_entree": date_entree.isoformat(),
            "date_sortie": date_sortie,
            "entite": rng.choice(ENTITES),
        })
    return rows


def generate_mutuelle_adherents(
    rng: random.Random,
    rh_rows: list[dict[str, str]],
) -> tuple[list[dict[str, str]], dict[str, int]]:
    rows: list[dict[str, str]] = []
    stats = {
        "doublons_adherents": 0,
        "nir_mal_formates": 0,
        "sortis_encore_actifs": 0,
        "ayants_droit_orphelins_id_inexistant": 0,
        "ayants_droit_orphelins_od_radie": 0,
    }

    adherent_counter = 1
    ouvrant_by_matricule: dict[str, dict[str, str]] = {}

    for rh in rh_rows:
        id_adh = f"ADH{adherent_counter:05d}"
        adherent_counter += 1
        d_entree = date.fromisoformat(rh["date_entree"])
        d_adhesion = min(REFERENCE_DATE - timedelta(days=10), d_entree + timedelta(days=rng.randint(0, 30)))

        if rh["statut_rh"] == "Actif":
            statut_mut = "Actif"
            formule = rng.choices(FORMULES, weights=[0.25, 0.50, 0.25])[0]
        elif rh["statut_rh"] == "Retraité":
            statut_mut = "Actif"  # Maintien Loi Evin
            formule = "Retraite Evin"
        else:
            statut_mut = "Radié"
            formule = rng.choices(FORMULES, weights=[0.30, 0.45, 0.25])[0]

        row = {
            "id_adherent": id_adh,
            "matricule": rh["matricule"],
            "nir_masque": generate_valid_nir_masque(rng),
            "type_beneficiaire": "OuvrantDroit",
            "id_ouvrant_droit": "",
            "statut_mutuelle": statut_mut,
            "date_adhesion": d_adhesion.isoformat(),
            "formule": formule,
        }
        rows.append(row)
        ouvrant_by_matricule[rh["matricule"]] = row

        # Ayants droit (0 à 2)
        nb_ad = rng.choices([0, 1, 2], weights=[0.55, 0.30, 0.15])[0]
        for _ in range(nb_ad):
            ad_id = f"ADH{adherent_counter:05d}"
            adherent_counter += 1
            ad_date = min(REFERENCE_DATE - timedelta(days=5), d_adhesion + timedelta(days=rng.randint(0, 365)))
            rows.append({
                "id_adherent": ad_id,
                "matricule": rh["matricule"],
                "nir_masque": generate_valid_nir_masque(rng),
                "type_beneficiaire": "AyantDroit",
                "id_ouvrant_droit": id_adh,
                "statut_mutuelle": statut_mut,
                "date_adhesion": ad_date.isoformat(),
                "formule": formule,
            })

    # Anomalie 1 : Salariés sortis encore actifs en mutuelle (25 cas)
    sortis_rows = [r for r in rh_rows if r["statut_rh"] == "Sorti"]
    for rh in rng.sample(sortis_rows, k=min(25, len(sortis_rows))):
        od = ouvrant_by_matricule[rh["matricule"]]
        od["statut_mutuelle"] = "Actif"
        stats["sortis_encore_actifs"] += 1

    # Anomalie 2 : Ayants droit orphelins dont l'ouvrant droit est Radié mais eux restent Actif (10 cas)
    radies_ids = {r["id_adherent"] for r in rows if r["type_beneficiaire"] == "OuvrantDroit" and r["statut_mutuelle"] == "Radié"}
    ad_radies = [r for r in rows if r["type_beneficiaire"] == "AyantDroit" and r["id_ouvrant_droit"] in radies_ids]
    for ad in rng.sample(ad_radies, k=min(10, len(ad_radies))):
        ad["statut_mutuelle"] = "Actif"
        stats["ayants_droit_orphelins_od_radie"] += 1

    # Anomalie 3 : Ayants droit orphelins avec id_ouvrant_droit inexistant (10 cas)
    for k in range(1, 11):
        ad_id = f"ADH{adherent_counter:05d}"
        adherent_counter += 1
        d_adh = random_date(rng, date(2022, 1, 1), date(2026, 6, 1))
        rows.append({
            "id_adherent": ad_id,
            "matricule": f"EMP{rng.randint(1, NB_SALARIES):04d}",
            "nir_masque": generate_valid_nir_masque(rng),
            "type_beneficiaire": "AyantDroit",
            "id_ouvrant_droit": f"ADH99{k:03d}",  # Inexistant
            "statut_mutuelle": "Actif",
            "date_adhesion": d_adh.isoformat(),
            "formule": rng.choice(FORMULES),
        })
        stats["ayants_droit_orphelins_id_inexistant"] += 1

    # Anomalie 4 : Doublons d'adhérents (même matricule + nir_masque + type_beneficiaire, nouvel id_adherent)
    ouvrants_actifs = [r for r in rows if r["type_beneficiaire"] == "OuvrantDroit" and r["statut_mutuelle"] == "Actif"]
    for src in rng.sample(ouvrants_actifs, k=15):
        dup_id = f"ADH{adherent_counter:05d}"
        adherent_counter += 1
        rows.append({
            "id_adherent": dup_id,
            "matricule": src["matricule"],
            "nir_masque": src["nir_masque"],
            "type_beneficiaire": src["type_beneficiaire"],
            "id_ouvrant_droit": "",
            "statut_mutuelle": src["statut_mutuelle"],
            "date_adhesion": src["date_adhesion"],
            "formule": src["formule"],
        })
        stats["doublons_adherents"] += 1

    # Anomalie 5 : NIR mal formatés (28 cas)
    for row in rng.sample(rows, k=28):
        row["nir_masque"] = generate_malformed_nir(rng)
        stats["nir_mal_formates"] += 1

    return rows, stats


def generate_prestations_sante(
    rng: random.Random,
    adherents_rows: list[dict[str, str]],
) -> tuple[list[dict[str, object]], dict[str, int]]:
    rows: list[dict[str, object]] = []
    stats = {
        "doublons_prestations": 0,
        "remboursements_superieurs_frais": 0,
        "soins_avant_adhesion": 0,
    }

    adherents_pool = [r for r in adherents_rows if r["statut_mutuelle"] == "Actif"]
    prest_counter = 1

    for _ in range(NB_PRESTATIONS_BASE):
        adh = rng.choice(adherents_pool)
        d_adh = date.fromisoformat(adh["date_adhesion"])
        start_soins = max(d_adh, date(2025, 1, 1))
        d_soins = random_date(rng, start_soins, REFERENCE_DATE - timedelta(days=1))

        acte, min_f, max_f, pct_secu, pct_mut = rng.choice(ACTES_CONFIG)
        frais_reel = round(rng.uniform(min_f, max_f), 2)
        remb_secu = round(frais_reel * pct_secu * rng.uniform(0.90, 1.00), 2)
        remb_mut = round(frais_reel * pct_mut * rng.uniform(0.85, 1.00), 2)
        # S'assure qu'hors anomalie, secu + mut <= frais_reel
        if remb_secu + remb_mut > frais_reel:
            remb_mut = round(max(0.0, frais_reel - remb_secu), 2)

        rows.append({
            "id_prestation": f"PREST{prest_counter:05d}",
            "id_adherent": adh["id_adherent"],
            "date_soins": d_soins.isoformat(),
            "acte": acte,
            "frais_reel": f"{frais_reel:.2f}",
            "remboursement_secu": f"{remb_secu:.2f}",
            "remboursement_mutuelle": f"{remb_mut:.2f}",
        })
        prest_counter += 1

    # Anomalie 1 : Remboursements > frais réels (32 cas)
    for row in rng.sample(rows, k=32):
        frais = float(str(row["frais_reel"]))
        secu = float(str(row["remboursement_secu"]))
        excedent = round(rng.uniform(12.0, 95.0), 2)
        row["remboursement_mutuelle"] = f"{round(frais - secu + excedent, 2):.2f}"
        stats["remboursements_superieurs_frais"] += 1

    # Anomalie 2 : Soins avant date d'adhésion (25 cas)
    adh_date_map = {r["id_adherent"]: date.fromisoformat(r["date_adhesion"]) for r in adherents_rows}
    candidates = [r for r in rows if adh_date_map[str(r["id_adherent"])] > date(2024, 2, 1)]
    for row in rng.sample(candidates, k=min(25, len(candidates))):
        d_adh = adh_date_map[str(row["id_adherent"])]
        d_soins_bad = d_adh - timedelta(days=rng.randint(15, 240))
        row["date_soins"] = d_soins_bad.isoformat()
        stats["soins_avant_adhesion"] += 1

    # Anomalie 3 : Doublons de prestations (20 cas : même adhérent, date, acte, frais_reel)
    for src in rng.sample(rows, k=20):
        rows.append({
            "id_prestation": f"PREST{prest_counter:05d}",
            "id_adherent": src["id_adherent"],
            "date_soins": src["date_soins"],
            "acte": src["acte"],
            "frais_reel": src["frais_reel"],
            "remboursement_secu": src["remboursement_secu"],
            "remboursement_mutuelle": src["remboursement_mutuelle"],
        })
        prest_counter += 1
        stats["doublons_prestations"] += 1

    return rows, stats


def generate_habilitations(
    rng: random.Random,
    rh_rows: list[dict[str, str]],
) -> tuple[list[dict[str, str]], dict[str, int]]:
    rows: list[dict[str, str]] = []
    stats = {
        "comptes_orphelins_sortis": 0,
        "comptes_orphelins_inconnus": 0,
        "acces_excessifs_sante": 0,
        "revues_obsoletes_sante": 0,
        "doublons_habilitations": 0,
    }

    actifs = [r for r in rh_rows if r["statut_rh"] == "Actif"]
    sortis = [r for r in rh_rows if r["statut_rh"] == "Sorti"]

    # Habilitations légitimes pour les actifs
    for rh in actifs:
        nb_outils = rng.choices([1, 2], weights=[0.70, 0.30])[0]
        for _ in range(nb_outils):
            if rng.random() < 0.32:
                outil = rng.choice(OUTILS_SANTE)
                role = rng.choice(ROLES_SANTE_LEGITIMES)
                acces_sante = "Oui"
            else:
                outil = rng.choice(OUTILS_NON_SANTE)
                role = rng.choice(ROLES_NON_SANTE)
                acces_sante = "Non"

            d_entree = date.fromisoformat(rh["date_entree"])
            d_attrib = random_date(rng, max(d_entree, date(2022, 1, 1)), REFERENCE_DATE - timedelta(days=30))
            d_revue = random_date(rng, max(d_attrib, REFERENCE_DATE - timedelta(days=330)), REFERENCE_DATE - timedelta(days=2))
            rows.append({
                "matricule": rh["matricule"],
                "outil": outil,
                "role": role,
                "acces_donnees_sante": acces_sante,
                "date_attribution": d_attrib.isoformat(),
                "derniere_revue": d_revue.isoformat(),
                "statut_acces": "Actif",
            })

    # Anciens comptes correctement révoqués pour les sortis
    for rh in rng.sample(sortis, k=min(80, len(sortis))):
        d_sortie = date.fromisoformat(rh["date_sortie"])
        d_attrib = random_date(rng, date.fromisoformat(rh["date_entree"]), max(date.fromisoformat(rh["date_entree"]), d_sortie - timedelta(days=60)))
        rows.append({
            "matricule": rh["matricule"],
            "outil": rng.choice(OUTILS_NON_SANTE + OUTILS_SANTE),
            "role": rng.choice(ROLES_NON_SANTE),
            "acces_donnees_sante": "Non",
            "date_attribution": d_attrib.isoformat(),
            "derniere_revue": d_sortie.isoformat(),
            "statut_acces": "Révoqué",
        })

    # Anomalie 1 : Comptes orphelins de salariés Sortis toujours Actif (20 cas)
    for rh in rng.sample(sortis, k=min(20, len(sortis))):
        d_sortie = date.fromisoformat(rh["date_sortie"])
        acces_sante = "Oui" if rng.random() < 0.4 else "Non"
        outil = rng.choice(OUTILS_SANTE if acces_sante == "Oui" else OUTILS_NON_SANTE)
        role = rng.choice(ROLES_SANTE_LEGITIMES if acces_sante == "Oui" else ROLES_NON_SANTE)
        d_attrib = random_date(rng, date(2020, 1, 1), max(date(2020, 1, 2), d_sortie - timedelta(days=90)))
        d_revue = random_date(rng, date(2023, 1, 1), d_sortie)
        rows.append({
            "matricule": rh["matricule"],
            "outil": outil,
            "role": role,
            "acces_donnees_sante": acces_sante,
            "date_attribution": d_attrib.isoformat(),
            "derniere_revue": d_revue.isoformat(),
            "statut_acces": "Actif",
        })
        stats["comptes_orphelins_sortis"] += 1

    # Anomalie 2 : Comptes orphelins avec matricule inconnu du RH (8 cas)
    for k in range(1, 9):
        d_attrib = random_date(rng, date(2023, 1, 1), date(2026, 2, 1))
        rows.append({
            "matricule": f"EXT90{k:02d}",
            "outil": rng.choice(OUTILS_SANTE + OUTILS_NON_SANTE),
            "role": rng.choice(["Consultant Externe", "Prestataire IT", "Stagiaire"]),
            "acces_donnees_sante": rng.choice(["Oui", "Non"]),
            "date_attribution": d_attrib.isoformat(),
            "derniere_revue": "",
            "statut_acces": "Actif",
        })
        stats["comptes_orphelins_inconnus"] += 1

    # Anomalie 3 : Accès excessifs aux données de santé (22 rôles non-santé avec accès Oui et Actif)
    non_sante_actifs = [r for r in rows if r["statut_acces"] == "Actif" and r["role"] in ROLES_NON_SANTE and r["acces_donnees_sante"] == "Non"]
    for row in rng.sample(non_sante_actifs, k=min(22, len(non_sante_actifs))):
        row["outil"] = rng.choice(OUTILS_SANTE)
        row["acces_donnees_sante"] = "Oui"
        stats["acces_excessifs_sante"] += 1

    # Anomalie 4 : Revues de droits obsolètes (> 365 jours) sur accès données santé (15 cas)
    sante_actifs = [r for r in rows if r["statut_acces"] == "Actif" and r["acces_donnees_sante"] == "Oui"]
    for row in rng.sample(sante_actifs, k=min(15, len(sante_actifs))):
        old_review = REFERENCE_DATE - timedelta(days=rng.randint(400, 900))
        row["derniere_revue"] = old_review.isoformat()
        stats["revues_obsoletes_sante"] += 1

    # Anomalie 5 : Doublons d'habilitations (10 cas)
    for src in rng.sample([r for r in rows if r["statut_acces"] == "Actif"], k=10):
        rows.append(dict(src))
        stats["doublons_habilitations"] += 1

    return rows, stats


def generate_incidents_dora(rng: random.Random) -> tuple[list[dict[str, object]], dict[str, int]]:
    rows: list[dict[str, object]] = []

    # 25 incidents mineurs / modérés (sous les seuils majeurs DORA)
    for i in range(1, 26):
        year = 2025 if i <= 11 else 2026
        start_d = date(year, 1, 1)
        end_d = date(year, 12, 15)
        d = random_date(rng, start_d, end_d)
        hour = rng.randint(7, 20)
        minute = rng.choice([0, 10, 15, 20, 30, 40, 45, 50])
        dt_debut = datetime(d.year, d.month, d.day, hour, minute, 0)

        rows.append({
            "id_incident": f"INC-{year}-{i:03d}",
            "date_debut": dt_debut.isoformat(),
            "duree_minutes": rng.randint(12, 95),
            "service_impacte": rng.choice(SERVICES_DORA),
            "prestataire_tic": rng.choice(PRESTATAIRES_TIC),
            "adherents_impactes": rng.randint(5, 140),
            "perte_donnees": "Non",
            "statut": rng.choices(["Clôturé", "En cours de résolution"], weights=[0.88, 0.12])[0],
        })

    # 3 incidents dépassant clairement les seuils majeurs DORA
    incidents_majeurs = [
        {
            "id_incident": "INC-2026-026",
            "date_debut": "2026-05-14T09:15:00",
            "duree_minutes": 415,
            "service_impacte": "Télétransmission NOEMIE",
            "prestataire_tic": "TeleTrans Core",
            "adherents_impactes": 840,
            "perte_donnees": "Non",
            "statut": "Notifié ACPR",
        },
        {
            "id_incident": "INC-2026-027",
            "date_debut": "2026-09-03T14:40:00",
            "duree_minutes": 185,
            "service_impacte": "Portail Adhérents",
            "prestataire_tic": "CloudHealth SaaS",
            "adherents_impactes": 420,
            "perte_donnees": "Oui",
            "statut": "En investigation",
        },
        {
            "id_incident": "INC-2026-028",
            "date_debut": "2026-11-26T08:05:00",
            "duree_minutes": 310,
            "service_impacte": "Paiement Prestations",
            "prestataire_tic": "PayMut Systems",
            "adherents_impactes": 610,
            "perte_donnees": "Non",
            "statut": "En cours de résolution",
        },
    ]
    rows.extend(incidents_majeurs)
    rows.sort(key=lambda r: str(r["date_debut"]))

    return rows, {"incidents_majeurs_dora": len(incidents_majeurs)}


def main() -> None:
    rng = random.Random(SEED)

    rh_rows = generate_rh_effectifs(rng)
    adherents_rows, adh_stats = generate_mutuelle_adherents(rng, rh_rows)
    prestations_rows, prest_stats = generate_prestations_sante(rng, adherents_rows)
    habilitations_rows, hab_stats = generate_habilitations(rng, rh_rows)
    incidents_rows, dora_stats = generate_incidents_dora(rng)

    write_csv(
        OUTPUT_DIR / "rh_effectifs.csv",
        ["matricule", "nom", "prenom", "statut_rh", "date_entree", "date_sortie", "entite"],
        rh_rows,
    )
    write_csv(
        OUTPUT_DIR / "mutuelle_adherents.csv",
        ["id_adherent", "matricule", "nir_masque", "type_beneficiaire", "id_ouvrant_droit", "statut_mutuelle", "date_adhesion", "formule"],
        adherents_rows,
    )
    write_csv(
        OUTPUT_DIR / "prestations_sante.csv",
        ["id_prestation", "id_adherent", "date_soins", "acte", "frais_reel", "remboursement_secu", "remboursement_mutuelle"],
        prestations_rows,
    )
    write_csv(
        OUTPUT_DIR / "habilitations.csv",
        ["matricule", "outil", "role", "acces_donnees_sante", "date_attribution", "derniere_revue", "statut_acces"],
        habilitations_rows,
    )
    write_csv(
        OUTPUT_DIR / "incidents_dora.csv",
        ["id_incident", "date_debut", "duree_minutes", "service_impacte", "prestataire_tic", "adherents_impactes", "perte_donnees", "statut"],
        incidents_rows,
    )

    print("=== Génération QualiMut terminée (seed=42) ===")
    print(f"Dossier cible : {OUTPUT_DIR}")
    print(f"- rh_effectifs.csv       : {len(rh_rows)} lignes")
    print(f"- mutuelle_adherents.csv : {len(adherents_rows)} lignes")
    print(f"- prestations_sante.csv  : {len(prestations_rows)} lignes")
    print(f"- habilitations.csv      : {len(habilitations_rows)} lignes")
    print(f"- incidents_dora.csv     : {len(incidents_rows)} lignes")
    print("\n=== Anomalies injectées ===")
    for group_name, stats in [
        ("Mutuelle Adhérents", adh_stats),
        ("Prestations Santé", prest_stats),
        ("Habilitations", hab_stats),
        ("Incidents DORA", dora_stats),
    ]:
        print(f"[{group_name}]")
        for key, value in stats.items():
            print(f"  - {key}: {value}")


if __name__ == "__main__":
    main()
