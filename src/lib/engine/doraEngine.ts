import type { IncidentDoraRow } from './types';

export type QualificationDora = 'Majeur' | 'Mineur';
export type CritereMajeurDora = 'DUREE' | 'ADHERENTS_IMPACTES' | 'PERTE_DONNEES';
export type NiveauRisquePrestataire = 'Critique' | 'Élevé' | 'Modéré' | 'Faible';

export interface DoraThresholds {
	/** Seuil de durée d'indisponibilité qualifiant un incident Majeur DORA (défaut : 120 min). */
	dureeMajeureMinutes: number;
	/** Seuil de bénéficiaires impactés qualifiant un incident Majeur DORA (défaut : 200 adhérents). */
	adherentsImpactesMajeur: number;
	/** Toute perte/fuite de données qualifie-t-elle automatiquement l'incident en Majeur ? (défaut : true). */
	perteDonneesToujoursMajeur: boolean;
	/** Objectif de temps de reprise (Recovery Time Objective) en minutes (défaut : 120 min). */
	rtoCibleMinutes: number;
	/** Délai réglementaire de notification initiale ACPR en heures après le début/détection (défaut : 4h). */
	delaiNotificationInitialeHeures: number;
	/** Délai réglementaire du rapport intermédiaire ACPR en heures (défaut : 72h). */
	delaiNotificationIntermediaireHeures: number;
	/** Délai réglementaire du rapport final ACPR en jours (défaut : 30 jours). */
	delaiNotificationFinaleJours: number;
}

export interface DelaisNotificationDora {
	echeanceInitiale: string;
	echeanceIntermediaire: string;
	echeanceFinale: string;
	dejaNotifieAcpr: boolean;
	alerteNotificationRequise: boolean;
}

export interface EvaluatedDoraIncident extends IncidentDoraRow {
	qualification: QualificationDora;
	criteresDeclenches: CritereMajeurDora[];
	rtoCibleMinutes: number;
	rtoRespecte: boolean;
	depassementRtoMinutes: number;
	requiertNotificationAcpr: boolean;
	delaisNotification: DelaisNotificationDora | null;
}

export interface PrestataireTicExposure {
	prestataire: string;
	estTiersExterne: boolean;
	totalIncidents: number;
	incidentsMajeurs: number;
	incidentsPerteDonnees: number;
	dureeCumuleeMinutes: number;
	adherentsImpactesCumules: number;
	tauxRespectRtoPct: number;
	partIndisponibiliteTotalePct: number;
	servicesImpactes: string[];
	niveauRisque: NiveauRisquePrestataire;
}

export interface DoraEvaluationReport {
	seuils: DoraThresholds;
	kpis: {
		totalIncidents: number;
		incidentsMajeurs: number;
		incidentsMineurs: number;
		incidentsRtoDepasse: number;
		tauxRespectRtoPct: number;
		notificationsAcprManquantes: number;
		dureeTotaleMinutes: number;
		prestatairesCritiquesOuEleves: number;
	};
	incidents: EvaluatedDoraIncident[];
	expositionPrestataires: PrestataireTicExposure[];
}

export const DEFAULT_DORA_THRESHOLDS: DoraThresholds = {
	dureeMajeureMinutes: 120,
	adherentsImpactesMajeur: 200,
	perteDonneesToujoursMajeur: true,
	rtoCibleMinutes: 120,
	delaiNotificationInitialeHeures: 4,
	delaiNotificationIntermediaireHeures: 72,
	delaiNotificationFinaleJours: 30
};

function round1(value: number): number {
	return Math.round(value * 10) / 10;
}

/**
 * Ajoute un nombre de minutes à une date/heure ISO locale (YYYY-MM-DDTHH:MM:SS)
 * de façon déterministe (indépendante du fuseau horaire de la machine hôte).
 */
export function addMinutesToIsoDateTime(isoDateTime: string, minutesToAdd: number): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(
		isoDateTime.trim()
	);
	if (!match) return isoDateTime;

	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const hour = Number(match[4]);
	const minute = Number(match[5]);
	const second = Number(match[6] ?? '0');

	const baseMs = Date.UTC(year, month - 1, day, hour, minute, second);
	const target = new Date(baseMs + minutesToAdd * 60_000);

	const pad = (n: number): string => String(n).padStart(2, '0');
	return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}T${pad(target.getUTCHours())}:${pad(target.getUTCMinutes())}:${pad(target.getUTCSeconds())}`;
}

function computeProviderRiskLevel(entry: {
	incidentsMajeurs: number;
	incidentsPerteDonnees: number;
	partIndisponibiliteTotalePct: number;
	tauxRespectRtoPct: number;
	totalIncidents: number;
}): NiveauRisquePrestataire {
	if (entry.incidentsPerteDonnees > 0 || entry.incidentsMajeurs >= 2) {
		return 'Critique';
	}
	if (entry.incidentsMajeurs === 1 || entry.partIndisponibiliteTotalePct >= 25) {
		return 'Élevé';
	}
	if (entry.tauxRespectRtoPct < 100 || entry.totalIncidents >= 4) {
		return 'Modéré';
	}
	return 'Faible';
}

const RISK_ORDER: Record<NiveauRisquePrestataire, number> = {
	Critique: 4,
	Élevé: 3,
	Modéré: 2,
	Faible: 1
};

/**
 * Évalue le registre des incidents TIC selon les seuils réglementaires DORA :
 * - Qualification Incident Majeur DORA vs Mineur
 * - Calcul du respect du RTO (Recovery Time Objective)
 * - Calcul des échéances de notification réglementaire ACPR (initiale +4h, intermédiaire +72h, finale +30j)
 * - Cartographie de l'exposition et concentration par prestataire TIC
 */
export function evaluateDoraIncidents(
	incidents: IncidentDoraRow[],
	customThresholds: Partial<DoraThresholds> = {}
): DoraEvaluationReport {
	const seuils: DoraThresholds = {
		...DEFAULT_DORA_THRESHOLDS,
		...customThresholds
	};

	let incidentsMajeurs = 0;
	let incidentsRtoDepasse = 0;
	let notificationsAcprManquantes = 0;
	let dureeTotaleMinutes = 0;

	const evaluated: EvaluatedDoraIncident[] = incidents.map((inc) => {
		dureeTotaleMinutes += inc.duree_minutes;

		const criteresDeclenches: CritereMajeurDora[] = [];
		if (inc.duree_minutes >= seuils.dureeMajeureMinutes) {
			criteresDeclenches.push('DUREE');
		}
		if (inc.adherents_impactes >= seuils.adherentsImpactesMajeur) {
			criteresDeclenches.push('ADHERENTS_IMPACTES');
		}
		if (seuils.perteDonneesToujoursMajeur && inc.perte_donnees === 'Oui') {
			criteresDeclenches.push('PERTE_DONNEES');
		}

		const estMajeur = criteresDeclenches.length > 0;
		const qualification: QualificationDora = estMajeur ? 'Majeur' : 'Mineur';
		if (estMajeur) {
			incidentsMajeurs += 1;
		}

		const rtoRespecte = inc.duree_minutes <= seuils.rtoCibleMinutes;
		const depassementRtoMinutes = Math.max(0, inc.duree_minutes - seuils.rtoCibleMinutes);
		if (!rtoRespecte) {
			incidentsRtoDepasse += 1;
		}

		let delaisNotification: DelaisNotificationDora | null = null;
		if (estMajeur) {
			const dejaNotifieAcpr = inc.statut.trim().toLowerCase() === 'notifié acpr';
			const alerteNotificationRequise = !dejaNotifieAcpr;
			if (alerteNotificationRequise) {
				notificationsAcprManquantes += 1;
			}

			delaisNotification = {
				echeanceInitiale: addMinutesToIsoDateTime(
					inc.date_debut,
					seuils.delaiNotificationInitialeHeures * 60
				),
				echeanceIntermediaire: addMinutesToIsoDateTime(
					inc.date_debut,
					seuils.delaiNotificationIntermediaireHeures * 60
				),
				echeanceFinale: addMinutesToIsoDateTime(
					inc.date_debut,
					seuils.delaiNotificationFinaleJours * 24 * 60
				),
				dejaNotifieAcpr,
				alerteNotificationRequise
			};
		}

		return {
			...inc,
			qualification,
			criteresDeclenches,
			rtoCibleMinutes: seuils.rtoCibleMinutes,
			rtoRespecte,
			depassementRtoMinutes,
			requiertNotificationAcpr: estMajeur,
			delaisNotification
		};
	});

	// Agrégation de l'exposition par prestataire TIC
	const providerMap = new Map<
		string,
		{
			totalIncidents: number;
			incidentsMajeurs: number;
			incidentsPerteDonnees: number;
			incidentsRtoOk: number;
			dureeCumuleeMinutes: number;
			adherentsImpactesCumules: number;
			services: Set<string>;
		}
	>();

	for (const inc of evaluated) {
		const key = inc.prestataire_tic || 'Non renseigné';
		let agg = providerMap.get(key);
		if (!agg) {
			agg = {
				totalIncidents: 0,
				incidentsMajeurs: 0,
				incidentsPerteDonnees: 0,
				incidentsRtoOk: 0,
				dureeCumuleeMinutes: 0,
				adherentsImpactesCumules: 0,
				services: new Set<string>()
			};
			providerMap.set(key, agg);
		}
		agg.totalIncidents += 1;
		if (inc.qualification === 'Majeur') agg.incidentsMajeurs += 1;
		if (inc.perte_donnees === 'Oui') agg.incidentsPerteDonnees += 1;
		if (inc.rtoRespecte) agg.incidentsRtoOk += 1;
		agg.dureeCumuleeMinutes += inc.duree_minutes;
		agg.adherentsImpactesCumules += inc.adherents_impactes;
		if (inc.service_impacte) agg.services.add(inc.service_impacte);
	}

	const expositionPrestataires: PrestataireTicExposure[] = [];
	for (const [prestataire, agg] of providerMap.entries()) {
		const tauxRespectRtoPct = round1((agg.incidentsRtoOk / agg.totalIncidents) * 100);
		const partIndisponibiliteTotalePct =
			dureeTotaleMinutes > 0 ? round1((agg.dureeCumuleeMinutes / dureeTotaleMinutes) * 100) : 0;
		const niveauRisque = computeProviderRiskLevel({
			incidentsMajeurs: agg.incidentsMajeurs,
			incidentsPerteDonnees: agg.incidentsPerteDonnees,
			partIndisponibiliteTotalePct,
			tauxRespectRtoPct,
			totalIncidents: agg.totalIncidents
		});

		expositionPrestataires.push({
			prestataire,
			estTiersExterne: prestataire.toLowerCase() !== 'interne',
			totalIncidents: agg.totalIncidents,
			incidentsMajeurs: agg.incidentsMajeurs,
			incidentsPerteDonnees: agg.incidentsPerteDonnees,
			dureeCumuleeMinutes: agg.dureeCumuleeMinutes,
			adherentsImpactesCumules: agg.adherentsImpactesCumules,
			tauxRespectRtoPct,
			partIndisponibiliteTotalePct,
			servicesImpactes: [...agg.services].sort(),
			niveauRisque
		});
	}

	expositionPrestataires.sort((a, b) => {
		const riskDiff = RISK_ORDER[b.niveauRisque] - RISK_ORDER[a.niveauRisque];
		if (riskDiff !== 0) return riskDiff;
		if (b.incidentsMajeurs !== a.incidentsMajeurs) return b.incidentsMajeurs - a.incidentsMajeurs;
		return b.dureeCumuleeMinutes - a.dureeCumuleeMinutes;
	});

	const totalIncidents = evaluated.length;
	const incidentsRtoOkTotal = totalIncidents - incidentsRtoDepasse;
	const tauxRespectRtoPct =
		totalIncidents === 0 ? 100 : round1((incidentsRtoOkTotal / totalIncidents) * 100);
	const prestatairesCritiquesOuEleves = expositionPrestataires.filter(
		(p) => p.niveauRisque === 'Critique' || p.niveauRisque === 'Élevé'
	).length;

	return {
		seuils,
		kpis: {
			totalIncidents,
			incidentsMajeurs,
			incidentsMineurs: totalIncidents - incidentsMajeurs,
			incidentsRtoDepasse,
			tauxRespectRtoPct,
			notificationsAcprManquantes,
			dureeTotaleMinutes,
			prestatairesCritiquesOuEleves
		},
		incidents: evaluated,
		expositionPrestataires
	};
}
