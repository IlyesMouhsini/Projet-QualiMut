import * as XLSX from 'xlsx';
import type {
	AccessAuditReport,
	DataQualityReport,
	DoraEvaluationReport,
	HabilitationRow,
	MutuelleAdherentRow,
	PrestationSanteRow,
	RhEffectifRow
} from '$lib/engine';
import type { IamReviewDecision } from '$lib/stores/cockpit.svelte';
import { buildPrivacyNamePairs, formatNir, formatPersonName, scrubFreeText } from '$lib/utils/privacy';

export interface CommitteeExportInput {
	datasetMode: 'demo' | 'custom';
	privacyMode: boolean;
	referenceDate?: string;
	rhEffectifs: RhEffectifRow[];
	mutuelleAdherents: MutuelleAdherentRow[];
	prestationsSante: PrestationSanteRow[];
	habilitations: HabilitationRow[];
	dataQualityReport: DataQualityReport;
	baselineAccessReport: AccessAuditReport;
	accessReport: AccessAuditReport;
	doraReport: DoraEvaluationReport;
	iamDecisions: Record<string, IamReviewDecision>;
}

const DECISION_LABELS: Record<IamReviewDecision, string> = {
	revoke: 'Révoqué (Simulation)',
	restrict_health: 'Accès santé retiré (Simulation)',
	approve: 'Validé & Recertifié 90j (Simulation)'
};

function computeColumnWidths(rows: Record<string, unknown>[], minWidth = 12, maxWidth = 54): XLSX.ColInfo[] {
	const firstRow = rows[0];
	if (!firstRow) return [];
	const keys = Object.keys(firstRow);

	return keys.map((key) => {
		let longest = key.length;
		for (const row of rows) {
			const val = row[key];
			const len = val === null || val === undefined ? 0 : String(val).length;
			if (len > longest) longest = len;
		}
		return { wch: Math.min(maxWidth, Math.max(minWidth, longest + 3)) };
	});
}

function setAutoFilter(sheet: XLSX.WorkSheet): void {
	const ref = sheet['!ref'];
	if (ref) {
		sheet['!autofilter'] = { ref };
	}
}

/**
 * Construit le classeur Excel Comité QualiMut (.xlsx) avec 4 onglets structurés :
 * 1. Synthese_KPIs
 * 2. Anomalies_Referentiel
 * 3. Revue_Habilitations
 * 4. Registre_DORA
 */
export function buildCommitteeWorkbook(input: CommitteeExportInput): XLSX.WorkBook {
	const workbook = XLSX.utils.book_new();
	const exportDate = new Date().toISOString().slice(0, 10);
	const referenceDate = input.referenceDate ?? '2026-12-20';
	const namePairs = buildPrivacyNamePairs(input.rhEffectifs);

	const rhByMatricule = new Map<string, RhEffectifRow>();
	for (const r of input.rhEffectifs) {
		rhByMatricule.set(r.matricule, r);
	}

	const adhById = new Map<string, MutuelleAdherentRow>();
	for (const a of input.mutuelleAdherents) {
		if (!adhById.has(a.id_adherent)) {
			adhById.set(a.id_adherent, a);
		}
	}

	const prestById = new Map<string, PrestationSanteRow>();
	for (const p of input.prestationsSante) {
		if (!prestById.has(p.id_prestation)) {
			prestById.set(p.id_prestation, p);
		}
	}

	// Indexation des décisions simulées par triplet (matricule|outil|role) pour l'onglet Revue_Habilitations
	const decisionByTuple = new Map<string, IamReviewDecision>();
	for (const [key, decision] of Object.entries(input.iamDecisions)) {
		const parts = key.split('::');
		if (parts.length >= 4) {
			const tuple = `${parts[1]}|${parts[2]}|${parts.slice(3).join('::')}`;
			decisionByTuple.set(tuple, decision);
		}
	}

	const dq = input.dataQualityReport;
	const iamBase = input.baselineAccessReport;
	const iamCurr = input.accessReport;
	const dora = input.doraReport;

	// =========================================================================
	// ONGLET 1 : Synthese_KPIs
	// =========================================================================
	const syntheseRows: Array<Record<string, string | number>> = [
		{
			Domaine: 'Contexte',
			Indicateur: 'Date de génération du reporting',
			Valeur: exportDate,
			Commentaire: `Date d'arrêté des données : ${referenceDate}`
		},
		{
			Domaine: 'Contexte',
			Indicateur: 'Source du jeu de données',
			Valeur: input.datasetMode === 'demo' ? 'Mode Démo (Synthétique)' : 'Lot CSV importé en local',
			Commentaire: `${input.rhEffectifs.length} RH • ${input.mutuelleAdherents.length} Adhérents • ${input.prestationsSante.length} Prestations • ${input.habilitations.length} Habilitations • ${dora.kpis.totalIncidents} Incidents`
		},
		{
			Domaine: 'Contexte',
			Indicateur: 'Mode Discrétion / Anonymisation RGPD',
			Valeur: input.privacyMode ? 'ACTIVE (Noms & NIR masqués)' : 'Désactivé (Données synthétiques)',
			Commentaire: 'Appliqué sur tous les onglets exportés'
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Score Qualité Global (/100)',
			Valeur: dq.scores.global,
			Commentaire: 'Moyenne équipondérée des 4 axes DAMA-DMBOK'
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Score Complétude (%)',
			Valeur: dq.scores.completude,
			Commentaire: `${dq.resume.parDimension['Complétude']} anomalie(s)`
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Score Unicité (%)',
			Valeur: dq.scores.unicite,
			Commentaire: `${dq.resume.parDimension['Unicité']} anomalie(s)`
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Score Validité (%)',
			Valeur: dq.scores.validite,
			Commentaire: `${dq.resume.parDimension['Validité']} anomalie(s)`
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Score Cohérence inter-fichiers (%)',
			Valeur: dq.scores.coherence,
			Commentaire: `${dq.resume.parDimension['Cohérence']} anomalie(s)`
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Total Anomalies Référentiel',
			Valeur: dq.resume.totalAnomalies,
			Commentaire: `${dq.resume.critiques} Critiques • ${dq.resume.majeures} Majeures • ${dq.resume.mineures} Mineures`
		},
		{
			Domaine: 'Qualité Référentiel',
			Indicateur: 'Montant Indu Prestations Estimé (€)',
			Valeur: dq.resume.montantInduEstime,
			Commentaire: 'Cumul sur-remboursements > frais réels, doublons et soins hors période'
		},
		{
			Domaine: 'Habilitations (IAM)',
			Indicateur: 'Taux de Conformité IAM initial (%)',
			Valeur: iamBase.scoreConformiteIam,
			Commentaire: `${iamBase.kpis.habilitationsActives} habilitations actives auditées`
		},
		{
			Domaine: 'Habilitations (IAM)',
			Indicateur: 'Taux de Conformité IAM après simulation (%)',
			Valeur: iamCurr.scoreConformiteIam,
			Commentaire: `${Object.keys(input.iamDecisions).length} décision(s) de revue enregistrée(s)`
		},
		{
			Domaine: 'Habilitations (IAM)',
			Indicateur: 'Comptes Orphelins actifs restants',
			Valeur: iamCurr.kpis.comptesOrphelins,
			Commentaire: `${iamCurr.kpis.orphelinsSortis} salariés sortis • ${iamCurr.kpis.orphelinsInconnus} matricules hors SIRH`
		},
		{
			Domaine: 'Habilitations (IAM)',
			Indicateur: 'Accès Excessifs aux Données de Santé (RGPD Art. 9)',
			Valeur: iamCurr.kpis.accesExcessifsSante,
			Commentaire: 'Rôles métier non habilités disposant du flag acces_donnees_sante = Oui'
		},
		{
			Domaine: 'Habilitations (IAM)',
			Indicateur: "Revues d'Accès Échues (> 90 jours)",
			Valeur: iamCurr.kpis.revuesEchues,
			Commentaire: 'Recertification trimestrielle dépassée ou absente'
		},
		{
			Domaine: 'Résilience DORA',
			Indicateur: 'Incidents Majeurs DORA qualifiés',
			Valeur: dora.kpis.incidentsMajeurs,
			Commentaire: `Seuils appliqués : durée >= ${dora.seuils.dureeMajeureMinutes} min, adhérents >= ${dora.seuils.adherentsImpactesMajeur}, perte données = ${dora.seuils.perteDonneesToujoursMajeur ? 'Oui' : 'Non'}`
		},
		{
			Domaine: 'Résilience DORA',
			Indicateur: 'Taux de Respect du RTO (%)',
			Valeur: dora.kpis.tauxRespectRtoPct,
			Commentaire: `RTO cible : ${dora.seuils.rtoCibleMinutes} min (${dora.kpis.incidentsRtoDepasse} dépassement(s))`
		},
		{
			Domaine: 'Résilience DORA',
			Indicateur: 'Notifications ACPR à soumettre',
			Valeur: dora.kpis.notificationsAcprManquantes,
			Commentaire: 'Incidents majeurs non encore passés au statut "Notifié ACPR"'
		},
		{
			Domaine: 'Résilience DORA',
			Indicateur: 'Prestataires TIC à risque Critique ou Élevé',
			Valeur: dora.kpis.prestatairesCritiquesOuEleves,
			Commentaire: `Durée cumulée d'indisponibilité : ${dora.kpis.dureeTotaleMinutes} min`
		}
	];

	const wsSynthese = XLSX.utils.json_to_sheet(syntheseRows);
	wsSynthese['!cols'] = [
		{ wch: 22 },
		{ wch: 44 },
		{ wch: 30 },
		{ wch: 64 }
	];
	setAutoFilter(wsSynthese);
	XLSX.utils.book_append_sheet(workbook, wsSynthese, 'Synthese_KPIs');

	// =========================================================================
	// ONGLET 2 : Anomalies_Referentiel
	// =========================================================================
	const anomaliesRows = dq.anomalies.map((a) => {
		const prest = a.identifiantCible.startsWith('PREST')
			? prestById.get(a.identifiantCible)
			: undefined;
		const adhId = prest
			? prest.id_adherent
			: a.identifiantCible.startsWith('ADH')
				? a.identifiantCible
				: undefined;
		const adh = adhId ? adhById.get(adhId) : undefined;
		const matricule = adh
			? adh.matricule
			: a.identifiantCible.startsWith('EMP')
				? a.identifiantCible
				: '';
		const rh = matricule ? rhByMatricule.get(matricule) : undefined;

		return {
			ID_Anomalie: a.id,
			Code_Regle: a.codeRegle,
			Dimension_DAMA: a.dimension,
			Gravite: a.gravite,
			Source: a.source,
			Identifiant_Cible: a.identifiantCible,
			Matricule_RH: matricule || '—',
			Collaborateur: rh ? formatPersonName(rh.prenom, rh.nom, input.privacyMode) : '—',
			Statut_RH: rh ? rh.statut_rh : 'Inconnu',
			Statut_Mutuelle: adh ? adh.statut_mutuelle : '—',
			NIR_Masque: adh ? formatNir(adh.nir_masque, input.privacyMode) : '—',
			Regle_Violee: a.regleViolee,
			Constat_Detaille: scrubFreeText(a.detail, input.privacyMode, namePairs),
			Impact_Financier_EUR: a.impactFinancierEstime ?? 0,
			Action_Corrective: a.actionCorrective
		};
	});

	const wsAnomalies =
		anomaliesRows.length > 0
			? XLSX.utils.json_to_sheet(anomaliesRows)
			: XLSX.utils.aoa_to_sheet([
					[
						'ID_Anomalie',
						'Code_Regle',
						'Dimension_DAMA',
						'Gravite',
						'Source',
						'Identifiant_Cible',
						'Matricule_RH',
						'Collaborateur',
						'Statut_RH',
						'Statut_Mutuelle',
						'NIR_Masque',
						'Regle_Violee',
						'Constat_Detaille',
						'Impact_Financier_EUR',
						'Action_Corrective'
					]
				]);
	wsAnomalies['!cols'] = computeColumnWidths(anomaliesRows, 14, 48);
	setAutoFilter(wsAnomalies);
	XLSX.utils.book_append_sheet(workbook, wsAnomalies, 'Anomalies_Referentiel');

	// =========================================================================
	// ONGLET 3 : Revue_Habilitations (Piste d'audit complète + décisions simulées)
	// =========================================================================
	const habRows = iamBase.anomalies.map((a) => {
		const rh = rhByMatricule.get(a.matricule);
		const tuple = `${a.matricule}|${a.outil}|${a.role}`;
		const decision = decisionByTuple.get(tuple);

		return {
			ID_Audit: a.id,
			Code_Regle: a.codeRegle,
			Categorie_Risque: a.categorie,
			Gravite: a.gravite,
			Matricule: a.matricule,
			Collaborateur: rh
				? formatPersonName(rh.prenom, rh.nom, input.privacyMode)
				: 'Hors référentiel RH',
			Statut_RH: a.statutRh,
			Outil: a.outil,
			Role: a.role,
			Acces_Donnees_Sante: a.accesDonneesSante ? 'Oui' : 'Non',
			Jours_Depuis_Revue: a.joursDepuisRevue ?? 'Jamais revu',
			Decision_Campagne: decision ? DECISION_LABELS[decision] : 'À traiter',
			Regle_Violee: a.regleViolee,
			Constat_Detaille: scrubFreeText(a.detail, input.privacyMode, namePairs),
			Action_Corrective: a.actionCorrective
		};
	});

	const wsHab =
		habRows.length > 0
			? XLSX.utils.json_to_sheet(habRows)
			: XLSX.utils.aoa_to_sheet([
					[
						'ID_Audit',
						'Code_Regle',
						'Categorie_Risque',
						'Gravite',
						'Matricule',
						'Collaborateur',
						'Statut_RH',
						'Outil',
						'Role',
						'Acces_Donnees_Sante',
						'Jours_Depuis_Revue',
						'Decision_Campagne',
						'Regle_Violee',
						'Constat_Detaille',
						'Action_Corrective'
					]
				]);
	wsHab['!cols'] = computeColumnWidths(habRows, 14, 48);
	setAutoFilter(wsHab);
	XLSX.utils.book_append_sheet(workbook, wsHab, 'Revue_Habilitations');

	// =========================================================================
	// ONGLET 4 : Registre_DORA
	// =========================================================================
	const doraRows = dora.incidents.map((inc) => ({
		ID_Incident: inc.id_incident,
		Date_Debut: inc.date_debut.replace('T', ' '),
		Service_Impacte: inc.service_impacte,
		Prestataire_TIC: inc.prestataire_tic,
		Type_Tiers: inc.prestataire_tic.toLowerCase() === 'interne' ? 'Interne' : 'Tiers externe',
		Duree_Minutes: inc.duree_minutes,
		RTO_Cible_Minutes: inc.rtoCibleMinutes,
		RTO_Respecte: inc.rtoRespecte ? 'Oui' : 'Non',
		Depassement_RTO_Min: inc.depassementRtoMinutes,
		Adherents_Impactes: inc.adherents_impactes,
		Perte_Donnees: inc.perte_donnees,
		Qualification_DORA: inc.qualification,
		Criteres_Declenches: inc.criteresDeclenches.join(' + ') || 'Aucun',
		Statut_Incident: inc.statut,
		Notification_ACPR_Requise: inc.requiertNotificationAcpr
			? inc.delaisNotification?.dejaNotifieAcpr
				? 'Oui (Déjà notifié)'
				: 'Oui (À soumettre !)'
			: 'Non',
		Echeance_Initiale_4h: inc.delaisNotification
			? inc.delaisNotification.echeanceInitiale.replace('T', ' ')
			: '—',
		Echeance_Intermediaire_72h: inc.delaisNotification
			? inc.delaisNotification.echeanceIntermediaire.replace('T', ' ')
			: '—',
		Echeance_Finale_30j: inc.delaisNotification
			? inc.delaisNotification.echeanceFinale.replace('T', ' ')
			: '—'
	}));

	const wsDora =
		doraRows.length > 0
			? XLSX.utils.json_to_sheet(doraRows)
			: XLSX.utils.aoa_to_sheet([
					[
						'ID_Incident',
						'Date_Debut',
						'Service_Impacte',
						'Prestataire_TIC',
						'Type_Tiers',
						'Duree_Minutes',
						'RTO_Cible_Minutes',
						'RTO_Respecte',
						'Depassement_RTO_Min',
						'Adherents_Impactes',
						'Perte_Donnees',
						'Qualification_DORA',
						'Criteres_Declenches',
						'Statut_Incident',
						'Notification_ACPR_Requise',
						'Echeance_Initiale_4h',
						'Echeance_Intermediaire_72h',
						'Echeance_Finale_30j'
					]
				]);
	wsDora['!cols'] = computeColumnWidths(doraRows, 14, 34);
	setAutoFilter(wsDora);
	XLSX.utils.book_append_sheet(workbook, wsDora, 'Registre_DORA');

	return workbook;
}

/**
 * Génère et télécharge directement le fichier .xlsx dans le navigateur (100 % client-side).
 */
export function downloadCommitteeExcelReport(input: CommitteeExportInput): string {
	const workbook = buildCommitteeWorkbook(input);
	const stamp = new Date().toISOString().slice(0, 10);
	const suffix = input.privacyMode ? '_RGPD' : '';
	const fileName = `QualiMut_Reporting_Comite_${stamp}${suffix}.xlsx`;
	XLSX.writeFile(workbook, fileName);
	return fileName;
}
