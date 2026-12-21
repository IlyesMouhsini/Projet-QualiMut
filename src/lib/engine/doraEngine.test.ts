import { describe, expect, it } from 'vitest';
import { addMinutesToIsoDateTime, evaluateDoraIncidents } from './doraEngine';
import type { IncidentDoraRow } from './types';

const INCIDENTS_FIXTURE: IncidentDoraRow[] = [
	{
		id_incident: 'INC-2026-001',
		date_debut: '2026-03-10T10:00:00',
		duree_minutes: 45,
		service_impacte: 'Messagerie Adhérents',
		prestataire_tic: 'Interne',
		adherents_impactes: 30,
		perte_donnees: 'Non',
		statut: 'Clôturé'
	},
	{
		id_incident: 'INC-2026-002',
		date_debut: '2026-05-14T09:15:00',
		duree_minutes: 415,
		service_impacte: 'Télétransmission NOEMIE',
		prestataire_tic: 'TeleTrans Core',
		adherents_impactes: 840,
		perte_donnees: 'Non',
		statut: 'Notifié ACPR'
	},
	{
		id_incident: 'INC-2026-003',
		date_debut: '2026-09-03T22:30:00',
		duree_minutes: 70, // Sous le seuil de durée et RTO (120 min), mais perte_donnees = Oui !
		service_impacte: 'Portail Adhérents',
		prestataire_tic: 'CloudHealth SaaS',
		adherents_impactes: 50,
		perte_donnees: 'Oui',
		statut: 'En investigation'
	}
];

describe('doraEngine — qualification DORA, RTO, notifications ACPR et risque prestataires TIC', () => {
	it('calcule de manière déterministe les échéances ISO (+4h, +72h, +30j)', () => {
		expect(addMinutesToIsoDateTime('2026-09-03T22:30:00', 4 * 60)).toBe('2026-09-04T02:30:00');
		expect(addMinutesToIsoDateTime('2026-09-03T22:30:00', 72 * 60)).toBe('2026-09-06T22:30:00');
		expect(addMinutesToIsoDateTime('2026-09-03T22:30:00', 30 * 24 * 60)).toBe(
			'2026-10-03T22:30:00'
		);
	});

	it('qualifie les incidents Majeurs vs Mineurs, vérifie le RTO et génère les délais réglementaires ACPR', () => {
		const report = evaluateDoraIncidents(INCIDENTS_FIXTURE);

		expect(report.kpis.totalIncidents).toBe(3);
		expect(report.kpis.incidentsMajeurs).toBe(2);
		expect(report.kpis.incidentsMineurs).toBe(1);
		expect(report.kpis.incidentsRtoDepasse).toBe(1);
		expect(report.kpis.notificationsAcprManquantes).toBe(1); // INC-2026-003 non encore notifié ACPR

		const mineur = report.incidents[0]!;
		expect(mineur.qualification).toBe('Mineur');
		expect(mineur.rtoRespecte).toBe(true);
		expect(mineur.delaisNotification).toBeNull();

		const majeurDuree = report.incidents[1]!;
		expect(majeurDuree.qualification).toBe('Majeur');
		expect(majeurDuree.criteresDeclenches).toEqual(['DUREE', 'ADHERENTS_IMPACTES']);
		expect(majeurDuree.rtoRespecte).toBe(false);
		expect(majeurDuree.depassementRtoMinutes).toBe(295);
		expect(majeurDuree.delaisNotification).toEqual({
			echeanceInitiale: '2026-05-14T13:15:00',
			echeanceIntermediaire: '2026-05-17T09:15:00',
			echeanceFinale: '2026-06-13T09:15:00',
			dejaNotifieAcpr: true,
			alerteNotificationRequise: false
		});

		const majeurPerteDonnees = report.incidents[2]!;
		expect(majeurPerteDonnees.qualification).toBe('Majeur');
		expect(majeurPerteDonnees.criteresDeclenches).toEqual(['PERTE_DONNEES']);
		expect(majeurPerteDonnees.rtoRespecte).toBe(true);
		expect(majeurPerteDonnees.delaisNotification?.alerteNotificationRequise).toBe(true);
	});

	it('réagit dynamiquement aux seuils DORA paramétrables et classe les prestataires TIC par exposition', () => {
		const reportStrict = evaluateDoraIncidents(INCIDENTS_FIXTURE, {
			dureeMajeureMinutes: 40,
			rtoCibleMinutes: 30
		});

		// Avec un seuil durci à 40 min, les 3 incidents deviennent Majeurs et dépassent le RTO de 30 min
		expect(reportStrict.kpis.incidentsMajeurs).toBe(3);
		expect(reportStrict.kpis.incidentsRtoDepasse).toBe(3);
		expect(reportStrict.kpis.tauxRespectRtoPct).toBe(0);

		// Exposition par prestataire : CloudHealth SaaS est Critique (perte de données = Oui)
		const topProvider = reportStrict.expositionPrestataires[0]!;
		expect(topProvider.prestataire).toBe('CloudHealth SaaS');
		expect(topProvider.estTiersExterne).toBe(true);
		expect(topProvider.niveauRisque).toBe('Critique');

		const interne = reportStrict.expositionPrestataires.find((p) => p.prestataire === 'Interne');
		expect(interne?.estTiersExterne).toBe(false);
	});
});
