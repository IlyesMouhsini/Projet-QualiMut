// ============================================================================
// QualiMut — Requête Power Query (Langage M) n°1
// Nom recommandé dans Excel : Controle_RH_Mutuelle
// Objet : Contrôle de qualité inter-fichiers SIRH (rh_effectifs.csv) vs
//         Portefeuille Adhérents (mutuelle_adherents.csv).
// ============================================================================
let
    // >>> PARAMÈTRE À ADAPTER À VOTRE POSTE (garder le séparateur final \ ou /) <<<
    // Exemple Windows : "C:\Users\VotreNom\Documents\Projet-QualiMut\static\data\"
    // Exemple macOS   : "/Users/VotreNom/Documents/Projet-QualiMut/static/data/"
    DossierData = "/Users/ilyesmouhsini/Documents/Projet-QualiMut/static/data/",

    // 1. Chargement et typage strict du référentiel SIRH (UTF-8, culture en-US pour dates ISO)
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

    // 2. Chargement et typage strict du portefeuille Mutuelle Adhérents
    MutBrut = Csv.Document(
        File.Contents(DossierData & "mutuelle_adherents.csv"),
        [Delimiter = ",", Columns = 8, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    MutEntetes = Table.PromoteHeaders(MutBrut, [PromoteAllScalars = true]),
    MutType = Table.TransformColumnTypes(
        MutEntetes,
        {
            {"id_adherent", type text},
            {"matricule", type text},
            {"nir_masque", type text},
            {"type_beneficiaire", type text},
            {"id_ouvrant_droit", type text},
            {"statut_mutuelle", type text},
            {"date_adhesion", type date},
            {"formule", type text}
        },
        "en-US"
    ),

    // 3. Fonction de validation réglementaire du NIR masqué ([1|2] AA MM DD *** *** CC)
    EstNirValide = (nir as nullable text) as logical =>
        let
            t = Text.Trim(if nir = null then "" else nir),
            parts = Text.Split(t, " "),
            okCount = List.Count(parts) = 7,
            sexeOk = okCount and (parts{0} = "1" or parts{0} = "2"),
            anneeNum = if okCount then try Number.FromText(parts{1}) otherwise -1 else -1,
            anneeOk = okCount and Text.Length(parts{1}) = 2 and anneeNum >= 0 and anneeNum <= 99,
            moisNum = if okCount then try Number.FromText(parts{2}) otherwise -1 else -1,
            moisOk = okCount and Text.Length(parts{2}) = 2 and moisNum >= 1 and moisNum <= 12,
            deptNum = if okCount then try Number.FromText(parts{3}) otherwise -1 else -1,
            deptOk = okCount and Text.Length(parts{3}) = 2 and ((deptNum >= 1 and deptNum <= 95) or parts{3} = "2A" or parts{3} = "2B"),
            masqueOk = okCount and parts{4} = "***" and parts{5} = "***",
            cleNum = if okCount then try Number.FromText(parts{6}) otherwise -1 else -1,
            cleOk = okCount and Text.Length(parts{6}) = 2 and cleNum >= 1 and cleNum <= 97
        in
            sexeOk and anneeOk and moisOk and deptOk and masqueOk and cleOk,

    // 4. Table auxiliaire des Ouvrants Droit pour vérifier le rattachement des Ayants Droit
    OuvrantsDroit = Table.SelectColumns(
        Table.SelectRows(MutType, each [type_beneficiaire] = "OuvrantDroit"),
        {"id_adherent", "statut_mutuelle"}
    ),
    OuvrantsUniques = Table.Distinct(OuvrantsDroit, {"id_adherent"}),

    // 5. Détection des doublons d'Ouvrants Droit actifs par matricule
    DoublonsOuvrant = Table.Group(
        Table.SelectRows(MutType, each [type_beneficiaire] = "OuvrantDroit" and [statut_mutuelle] = "Actif"),
        {"matricule"},
        {{"Nb_OD_Actifs_Matricule", each Table.RowCount(_), Int64.Type}}
    ),

    // 6. Détection des doublons de NIR non vides
    DoublonsNir = Table.Group(
        Table.SelectRows(MutType, each Text.Trim([nir_masque]) <> ""),
        {"nir_masque"},
        {{"Nb_Occurrences_NIR", each Table.RowCount(_), Int64.Type}}
    ),

    // 7. Croisements (Jointures LeftOuter) : Mutuelle + RH + Ouvrant Droit + Compteurs doublons
    JointRH = Table.NestedJoin(MutType, {"matricule"}, RhType, {"matricule"}, "RH", JoinKind.LeftOuter),
    DeveloppeRH = Table.ExpandTableColumn(
        JointRH,
        "RH",
        {"nom", "prenom", "statut_rh", "date_entree", "date_sortie", "entite"},
        {"nom_rh", "prenom_rh", "statut_rh", "date_entree_rh", "date_sortie_rh", "entite"}
    ),

    JointOD = Table.NestedJoin(DeveloppeRH, {"id_ouvrant_droit"}, OuvrantsUniques, {"id_adherent"}, "OD", JoinKind.LeftOuter),
    DeveloppeOD = Table.ExpandTableColumn(JointOD, "OD", {"statut_mutuelle"}, {"statut_ouvrant_droit"}),

    JointDupOD = Table.NestedJoin(DeveloppeOD, {"matricule"}, DoublonsOuvrant, {"matricule"}, "DupOD", JoinKind.LeftOuter),
    DeveloppeDupOD = Table.ExpandTableColumn(JointDupOD, "DupOD", {"Nb_OD_Actifs_Matricule"}, {"Nb_OD_Actifs_Matricule"}),

    JointDupNir = Table.NestedJoin(DeveloppeDupOD, {"nir_masque"}, DoublonsNir, {"nir_masque"}, "DupNir", JoinKind.LeftOuter),
    DeveloppeDupNir = Table.ExpandTableColumn(JointDupNir, "DupNir", {"Nb_Occurrences_NIR"}, {"Nb_Occurrences_NIR"}),

    // 8. Calcul des indicateurs métier d'anomalies (cohérents avec src/lib/engine/dataQuality.ts)
    AjoutFlagSortiActif = Table.AddColumn(
        DeveloppeDupNir,
        "Flag_Sorti_Actif",
        each [type_beneficiaire] = "OuvrantDroit" and [statut_rh] = "Sorti" and [statut_mutuelle] = "Actif",
        type logical
    ),
    AjoutFlagAyantOrphelin = Table.AddColumn(
        AjoutFlagSortiActif,
        "Flag_AyantDroit_Orphelin",
        each [type_beneficiaire] = "AyantDroit" and (
            Text.Trim([id_ouvrant_droit]) = "" or
            [statut_ouvrant_droit] = null or
            ([statut_mutuelle] = "Actif" and [statut_ouvrant_droit] <> "Actif")
        ),
        type logical
    ),
    AjoutFlagNirInvalide = Table.AddColumn(
        AjoutFlagAyantOrphelin,
        "Flag_NIR_Anomalie",
        each not EstNirValide([nir_masque]),
        type logical
    ),
    AjoutFlagDoublon = Table.AddColumn(
        AjoutFlagNirInvalide,
        "Flag_Doublon_Adherent",
        each (
            [type_beneficiaire] = "OuvrantDroit" and [statut_mutuelle] = "Actif" and ([Nb_OD_Actifs_Matricule] ?? 0) > 1
        ) or (
            EstNirValide([nir_masque]) and ([Nb_Occurrences_NIR] ?? 0) > 1
        ),
        type logical
    ),

    // 9. Qualification synthétique (Type d'anomalie prioritaire, Gravité, Statut et Action corrective)
    AjoutTypeAnomalie = Table.AddColumn(
        AjoutFlagDoublon,
        "Type_Anomalie",
        each
            if [statut_rh] = null then "Matricule absent du SIRH"
            else if [Flag_Sorti_Actif] then "Salarié sorti encore actif en mutuelle"
            else if [Flag_AyantDroit_Orphelin] and [statut_ouvrant_droit] = null then "Ayant droit orphelin (ouvrant droit inexistant)"
            else if [Flag_AyantDroit_Orphelin] then "Ayant droit actif rattaché à un ouvrant droit radié"
            else if [Flag_Doublon_Adherent] then "Doublon d'affiliation adhérent"
            else if Text.Trim([nir_masque]) = "" then "NIR absent (Complétude)"
            else if [Flag_NIR_Anomalie] then "NIR masqué mal formaté (Validité)"
            else "Aucune",
        type text
    ),
    AjoutGravite = Table.AddColumn(
        AjoutTypeAnomalie,
        "Gravite",
        each
            if [Flag_Sorti_Actif] then "Critique"
            else if [statut_rh] = null or [Flag_AyantDroit_Orphelin] or [Flag_Doublon_Adherent] or Text.Trim([nir_masque]) = "" then "Majeure"
            else if [Flag_NIR_Anomalie] then "Mineure"
            else "Conforme",
        type text
    ),
    AjoutStatutControle = Table.AddColumn(
        AjoutGravite,
        "Statut_Controle",
        each if [Gravite] = "Conforme" then "Conforme" else "Anomalie",
        type text
    ),
    AjoutAction = Table.AddColumn(
        AjoutStatutControle,
        "Action_Corrective",
        each
            if [Flag_Sorti_Actif] then "Radier rétroactivement à la date de sortie RH et couper NOEMIE"
            else if [Flag_AyantDroit_Orphelin] then "Rattacher à un ouvrant droit valide ou radier l'ayant droit"
            else if [Flag_Doublon_Adherent] then "Fusionner/radier le doublon et vérifier l'absence de double cotisation"
            else if [Flag_NIR_Anomalie] then "Collecter l'attestation Vitale et corriger le NIR"
            else "Aucune action requise",
        type text
    ),

    // 10. Nettoyage des colonnes techniques intermédiaires
    ResultatFinal = Table.RemoveColumns(
        AjoutAction,
        {"Nb_OD_Actifs_Matricule", "Nb_Occurrences_NIR"}
    )
in
    ResultatFinal
