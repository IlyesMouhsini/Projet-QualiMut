// ============================================================================
// QualiMut — Requête Power Query (Langage M) n°2
// Nom recommandé dans Excel : Audit_Habilitations_IAM
// Objet : Audit des habilitations (habilitations.csv) croisé avec le SIRH
//         (rh_effectifs.csv) : comptes orphelins, accès excessifs données de
//         santé (RGPD Art. 9), revues échues (> 90 jours) et doublons actifs.
// ============================================================================
let
    // >>> PARAMÈTRES À ADAPTER AU BESOIN <<<
    DossierData = "/Users/ilyesmouhsini/Documents/Projet-QualiMut/static/data/",
    DateArrete = #date(2026, 12, 20),
    SeuilRevueJours = 90,
    RolesSanteAutorises = {
        "Gestionnaire Prestations",
        "Médecin Conseil",
        "Chargé Relation Adhérents",
        "Analyste Data Santé",
        "Auditeur Interne"
    },

    // 1. Chargement et typage des habilitations applicatives
    HabBrut = Csv.Document(
        File.Contents(DossierData & "habilitations.csv"),
        [Delimiter = ",", Columns = 7, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    HabEntetes = Table.PromoteHeaders(HabBrut, [PromoteAllScalars = true]),
    HabType = Table.TransformColumnTypes(
        HabEntetes,
        {
            {"matricule", type text},
            {"outil", type text},
            {"role", type text},
            {"acces_donnees_sante", type text},
            {"date_attribution", type date},
            {"derniere_revue", type date},
            {"statut_acces", type text}
        },
        "en-US"
    ),

    // 2. Chargement et typage du référentiel SIRH
    RhBrut = Csv.Document(
        File.Contents(DossierData & "rh_effectifs.csv"),
        [Delimiter = ",", Columns = 7, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    RhEntetes = Table.PromoteHeaders(RhBrut, [PromoteAllScalars = true]),
    RhType = Table.TransformColumnTypes(
        RhEntetes,
        {
            {"matricule", type text},
            {"nom", type text},
            {"prenom", type text},
            {"statut_rh", type text},
            {"date_entree", type date},
            {"date_sortie", type date},
            {"entite", type text}
        },
        "en-US"
    ),

    // 3. Détection des doublons sur le triplet actif (matricule, outil, role)
    DoublonsActifs = Table.Group(
        Table.SelectRows(HabType, each [statut_acces] = "Actif"),
        {"matricule", "outil", "role"},
        {{"Nb_Occurrences_Actives", each Table.RowCount(_), Int64.Type}}
    ),

    // 4. Croisement Habilitations ↔ SIRH et comptage des doublons
    JointRH = Table.NestedJoin(HabType, {"matricule"}, RhType, {"matricule"}, "RH", JoinKind.LeftOuter),
    DeveloppeRH = Table.ExpandTableColumn(
        JointRH,
        "RH",
        {"nom", "prenom", "statut_rh", "date_sortie", "entite"},
        {"nom_rh", "prenom_rh", "statut_rh", "date_sortie_rh", "entite"}
    ),

    JointDup = Table.NestedJoin(
        DeveloppeRH,
        {"matricule", "outil", "role"},
        DoublonsActifs,
        {"matricule", "outil", "role"},
        "Dup",
        JoinKind.LeftOuter
    ),
    DeveloppeDup = Table.ExpandTableColumn(JointDup, "Dup", {"Nb_Occurrences_Actives"}, {"Nb_Occurrences_Actives"}),

    // 5. Calcul de l'ancienneté de la dernière revue des droits (en jours)
    AjoutAnciennete = Table.AddColumn(
        DeveloppeDup,
        "Anciennete_Revue_Jours",
        each if [derniere_revue] = null then null else Duration.Days(DateArrete - [derniere_revue]),
        Int64.Type
    ),

    // 6. Contrôles IAM sur les accès Actifs (alignés avec src/lib/engine/accessAudit.ts)
    AjoutOrphelin = Table.AddColumn(
        AjoutAnciennete,
        "Flag_Compte_Orphelin",
        each [statut_acces] = "Actif" and (
            [statut_rh] = null or [statut_rh] = "Sorti" or [statut_rh] = "Retraité"
        ),
        type logical
    ),
    AjoutSanteExcessif = Table.AddColumn(
        AjoutOrphelin,
        "Flag_Acces_Sante_Excessif",
        each [statut_acces] = "Actif" and [acces_donnees_sante] = "Oui" and not List.Contains(RolesSanteAutorises, [role]),
        type logical
    ),
    AjoutRevueEchue = Table.AddColumn(
        AjoutSanteExcessif,
        "Flag_Revue_Echue_90j",
        each [statut_acces] = "Actif" and (
            [Anciennete_Revue_Jours] = null or [Anciennete_Revue_Jours] > SeuilRevueJours
        ),
        type logical
    ),
    AjoutDoublon = Table.AddColumn(
        AjoutRevueEchue,
        "Flag_Doublon_Actif",
        each [statut_acces] = "Actif" and ([Nb_Occurrences_Actives] ?? 0) > 1,
        type logical
    ),

    // 7. Synthèse métier pour les Tableaux Croisés Dynamiques (TCD)
    AjoutAnomaliePrincipale = Table.AddColumn(
        AjoutDoublon,
        "Anomalie_Principale",
        each
            if [statut_acces] <> "Actif" then "Hors périmètre (Compte révoqué)"
            else if [Flag_Compte_Orphelin] and [statut_rh] = null then "Compte orphelin (Matricule hors SIRH)"
            else if [Flag_Compte_Orphelin] then "Compte orphelin (Salarié sorti/retraité)"
            else if [Flag_Acces_Sante_Excessif] then "Accès excessif Données Santé (RGPD Art. 9)"
            else if [Flag_Revue_Echue_90j] then "Revue d'accès échue (> 90 jours)"
            else if [Flag_Doublon_Actif] then "Doublon d'habilitation active"
            else "Conforme",
        type text
    ),
    AjoutGravite = Table.AddColumn(
        AjoutAnomaliePrincipale,
        "Gravite_IAM",
        each
            if [statut_acces] <> "Actif" then "Révoqué"
            else if [Flag_Compte_Orphelin] or [Flag_Acces_Sante_Excessif] then "Critique"
            else if [Flag_Revue_Echue_90j] and [acces_donnees_sante] = "Oui" then "Majeure"
            else if [Flag_Revue_Echue_90j] or [Flag_Doublon_Actif] then "Mineure"
            else "Conforme",
        type text
    ),
    AjoutAction = Table.AddColumn(
        AjoutGravite,
        "Action_Recommandee",
        each
            if [statut_acces] <> "Actif" then "Aucune (déjà révoqué)"
            else if [Flag_Compte_Orphelin] then "Révoquer immédiatement le compte et vérifier les logs post-sortie"
            else if [Flag_Acces_Sante_Excessif] then "Retirer le périmètre Données Santé (moindre privilège)"
            else if [Flag_Revue_Echue_90j] then "Lancer la recertification trimestrielle auprès du manager"
            else if [Flag_Doublon_Actif] then "Supprimer la ligne d'habilitation en doublon"
            else "Maintenir l'accès",
        type text
    ),

    ResultatFinal = Table.RemoveColumns(AjoutAction, {"Nb_Occurrences_Actives"})
in
    ResultatFinal
