import type { GraviteAnomalie, HabilitationRow, RhEffectifRow, StatutRh } from './types';

export type CategorieAnomalieAcces =
	| 'Compte Orphelin (Salarié Sorti)'
	| 'Compte Orphelin (Matricule Inconnu)'
	| 'Accès Excessif Données Santé'
	| "Revue d'Accès Échue (> 90j)"
	| "Doublon d'Habilitation";

export type CodeRegleAcces =
	| 'HAB_ORPH_SORTI'
	| 'HAB_ORPH_INCONNU'
	| 'HAB_SANTE_EXCESSIF'
	| 'HAB_REVUE_ECHUE'
	| 'HAB_DOUBLON';

export interface AccessAuditOptions {
	/** Date d'arrêté de l'audit au format YYYY-MM-DD (défaut : 2026-12-20). */
	referenceDate?: string;
	/** Délai maximal en jours depuis la dernière revue des droits (défaut : 90 jours). */
	maxReviewAgeDays?: number;
	/** Liste blanche des rôles métier habilités à consulter des données de santé (RGPD Art. 9). */
	authorizedHealthRoles?: string[];
}

export interface AccessAnomaly {
	id: string;
	codeRegle: CodeRegleAcces;
	categorie: CategorieAnomalieAcces;
	gravite: GraviteAnomalie;
	matricule: string;
	outil: string;
	role: string;
	accesDonneesSante: boolean;
	statutRh: StatutRh | 'Inconnu';
	joursDepuisRevue: number | null;
	regleViolee: string;
	detail: string;
	actionCorrective: string;
}

export interface AccessAuditReport {
	parametres: {
		referenceDate: string;
		maxReviewAgeDays: number;
		authorizedHealthRoles: string[];
	};
	scoreConformiteIam: number;
	kpis: {
		totalHabilitations: number;
		habilitationsActives: number;
		comptesOrphelins: number;
		orphelinsSortis: number;
		orphelinsInconnus: number;
		accesDonneesSanteActifs: number;
		accesExcessifsSante: number;
		revuesEchues: number;
		doublonsActifs: number;
	};
	anomalies: AccessAnomaly[];
}

export const DEFAULT_AUTHORIZED_HEALTH_ROLES: readonly string[] = [
	'Gestionnaire Prestations',
	'Médecin Conseil',
	'Chargé Relation Adhérents',
	'Analyste Data Santé',
	'Auditeur Interne'
];

export const DEFAULT_REFERENCE_DATE = '2026-12-20';
export const DEFAULT_MAX_REVIEW_AGE_DAYS = 90;

function parseIsoDateUtcMs(isoDate: string): number | null {
	const trimmed = isoDate.trim();
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	return Date.UTC(year, month - 1, day);
}

export function daysBetweenIsoDates(startIso: string, endIso: string): number | null {
	const startMs = parseIsoDateUtcMs(startIso);
	const endMs = parseIsoDateUtcMs(endIso);
	if (startMs === null || endMs === null) return null;
	return Math.floor((endMs - startMs) / 86_400_000);
}

/**
 * Audite les habilitations applicatives croisées avec le référentiel RH :
 * - Comptes orphelins (salariés sortis/retraités encore actifs ou matricules absents du RH)
 * - Accès excessifs aux données de santé (principe du moindre privilège / RGPD Art. 9)
 * - Revues d'accès échues (> 90 jours par défaut ou jamais revues)
 * - Doublons d'habilitations actives
 */
export function auditHabilitations(
	habilitations: HabilitationRow[],
	rhEffectifs: RhEffectifRow[],
	options: AccessAuditOptions = {}
): AccessAuditReport {
	const referenceDate = options.referenceDate ?? DEFAULT_REFERENCE_DATE;
	const maxReviewAgeDays = options.maxReviewAgeDays ?? DEFAULT_MAX_REVIEW_AGE_DAYS;
	const authorizedHealthRoles = options.authorizedHealthRoles ?? [
		...DEFAULT_AUTHORIZED_HEALTH_ROLES
	];
	const authorizedSet = new Set(authorizedHealthRoles);

	const rhByMatricule = new Map<string, RhEffectifRow>();
	for (const rh of rhEffectifs) {
		rhByMatricule.set(rh.matricule, rh);
	}

	const anomalies: AccessAnomaly[] = [];
	const nonCompliantActiveIndexes = new Set<number>();
	const seenActiveTuples = new Set<string>();

	let seq = 1;
	const nextId = (): string => `IAM-${String(seq++).padStart(4, '0')}`;

	let habilitationsActives = 0;
	let orphelinsSortis = 0;
	let orphelinsInconnus = 0;
	let accesDonneesSanteActifs = 0;
	let accesExcessifsSante = 0;
	let revuesEchues = 0;
	let doublonsActifs = 0;

	for (let idx = 0; idx < habilitations.length; idx++) {
		const hab = habilitations[idx];
		if (!hab || hab.statut_acces !== 'Actif') continue;

		habilitationsActives += 1;
		const accesSante = hab.acces_donnees_sante === 'Oui';
		if (accesSante) {
			accesDonneesSanteActifs += 1;
		}

		const rh = rhByMatricule.get(hab.matricule);
		const statutRh: StatutRh | 'Inconnu' = rh ? rh.statut_rh : 'Inconnu';
		const joursDepuisRevue = hab.derniere_revue.trim()
			? daysBetweenIsoDates(hab.derniere_revue, referenceDate)
			: null;

		// 1. Comptes orphelins (matricule inconnu ou collaborateur sorti / retraité)
		if (!rh) {
			orphelinsInconnus += 1;
			nonCompliantActiveIndexes.add(idx);
			anomalies.push({
				id: nextId(),
				codeRegle: 'HAB_ORPH_INCONNU',
				categorie: 'Compte Orphelin (Matricule Inconnu)',
				gravite: 'Critique',
				matricule: hab.matricule,
				outil: hab.outil,
				role: hab.role,
				accesDonneesSante: accesSante,
				statutRh,
				joursDepuisRevue,
				regleViolee: 'Tout compte actif doit être rattaché à une identité active du référentiel RH',
				detail: `Compte actif sur ${hab.outil} (${hab.role}) pour le matricule ${hab.matricule}, introuvable dans le SIRH.`,
				actionCorrective:
					'Désactiver immédiatement le compte non référencé et identifier le responsable du prestataire ou compte technique.'
			});
		} else if (rh.statut_rh === 'Sorti' || rh.statut_rh === 'Retraité') {
			orphelinsSortis += 1;
			nonCompliantActiveIndexes.add(idx);
			anomalies.push({
				id: nextId(),
				codeRegle: 'HAB_ORPH_SORTI',
				categorie: 'Compte Orphelin (Salarié Sorti)',
				gravite: 'Critique',
				matricule: hab.matricule,
				outil: hab.outil,
				role: hab.role,
				accesDonneesSante: accesSante,
				statutRh,
				joursDepuisRevue,
				regleViolee: "Révocation immédiate des accès SI au départ d'un collaborateur (Offboarding IAM)",
				detail: `Le collaborateur ${rh.prenom} ${rh.nom} (${hab.matricule}) est "${rh.statut_rh}" depuis le ${rh.date_sortie || 'N/A'} mais conserve un accès Actif à ${hab.outil}.`,
				actionCorrective:
					"Révoquer l'habilitation sur-le-champ, auditer les journaux de connexion post-sortie et corriger le workflow d'offboarding RH → IT."
			});
		}

		// 2. Accès excessifs aux données de santé (moindre privilège / RGPD Art. 9)
		if (accesSante && !authorizedSet.has(hab.role)) {
			accesExcessifsSante += 1;
			nonCompliantActiveIndexes.add(idx);
			anomalies.push({
				id: nextId(),
				codeRegle: 'HAB_SANTE_EXCESSIF',
				categorie: 'Accès Excessif Données Santé',
				gravite: 'Critique',
				matricule: hab.matricule,
				outil: hab.outil,
				role: hab.role,
				accesDonneesSante: true,
				statutRh,
				joursDepuisRevue,
				regleViolee:
					'Principe du moindre privilège & RGPD Art. 9 : accès aux données de santé réservé aux rôles habilités',
				detail: `Le rôle "${hab.role}" (${hab.matricule}) dispose d'un accès actif aux données de santé sur ${hab.outil}.`,
				actionCorrective:
					'Retirer le périmètre données de santé ou basculer le compte sur un profil anonymisé / agrégé.'
			});
		}

		// 3. Revue d'accès échue (> maxReviewAgeDays jours ou absente)
		if (joursDepuisRevue === null || joursDepuisRevue > maxReviewAgeDays) {
			revuesEchues += 1;
			nonCompliantActiveIndexes.add(idx);
			const detailRevue =
				joursDepuisRevue === null
					? `Aucune revue de droits enregistrée depuis l'attribution du ${hab.date_attribution}`
					: `Dernière revue effectuée le ${hab.derniere_revue}, soit il y a ${joursDepuisRevue} jours (seuil max : ${maxReviewAgeDays} jours)`;
			anomalies.push({
				id: nextId(),
				codeRegle: 'HAB_REVUE_ECHUE',
				categorie: "Revue d'Accès Échue (> 90j)",
				gravite: accesSante ? 'Majeure' : 'Mineure',
				matricule: hab.matricule,
				outil: hab.outil,
				role: hab.role,
				accesDonneesSante: accesSante,
				statutRh,
				joursDepuisRevue,
				regleViolee: `Revue périodique obligatoire des habilitations actives tous les ${maxReviewAgeDays} jours`,
				detail: `${hab.matricule} sur ${hab.outil} (${hab.role}) : ${detailRevue}.`,
				actionCorrective:
					'Lancer une campagne de recertification auprès du manager opérationnel pour confirmer ou révoquer le droit.'
			});
		}

		// 4. Doublon d'habilitation active
		const tupleKey = `${hab.matricule}|${hab.outil}|${hab.role}`;
		if (seenActiveTuples.has(tupleKey)) {
			doublonsActifs += 1;
			nonCompliantActiveIndexes.add(idx);
			anomalies.push({
				id: nextId(),
				codeRegle: 'HAB_DOUBLON',
				categorie: "Doublon d'Habilitation",
				gravite: 'Mineure',
				matricule: hab.matricule,
				outil: hab.outil,
				role: hab.role,
				accesDonneesSante: accesSante,
				statutRh,
				joursDepuisRevue,
				regleViolee: "Unicité des entrées d'habilitation actives (matricule, outil, rôle)",
				detail: `Entrée d'habilitation active dupliquée pour ${hab.matricule} sur ${hab.outil} avec le rôle "${hab.role}".`,
				actionCorrective: "Supprimer l'entrée redondante dans la matrice IAM."
			});
		} else {
			seenActiveTuples.add(tupleKey);
		}
	}

	const conformes = Math.max(0, habilitationsActives - nonCompliantActiveIndexes.size);
	const scoreConformiteIam =
		habilitationsActives === 0
			? 100
			: Math.round((conformes / habilitationsActives) * 1000) / 10;

	return {
		parametres: {
			referenceDate,
			maxReviewAgeDays,
			authorizedHealthRoles
		},
		scoreConformiteIam,
		kpis: {
			totalHabilitations: habilitations.length,
			habilitationsActives,
			comptesOrphelins: orphelinsSortis + orphelinsInconnus,
			orphelinsSortis,
			orphelinsInconnus,
			accesDonneesSanteActifs,
			accesExcessifsSante,
			revuesEchues,
			doublonsActifs
		},
		anomalies
	};
}
