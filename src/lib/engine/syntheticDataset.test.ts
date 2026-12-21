import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	auditHabilitations,
	evaluateDoraIncidents,
	parseHabilitationsCsv,
	parseIncidentsDoraCsv,
	parseMutuelleAdherentsCsv,
	parsePrestationsSanteCsv,
	parseRhEffectifsCsv,
	runDataQualityChecks
} from './index';

const DATA_DIR = resolve(process.cwd(), 'static/data');

describe('Intégration sur les 5 CSV synthétiques de la Brique 1 (static/data)', () => {
	const rhEffectifs = parseRhEffectifsCsv(
		readFileSync(resolve(DATA_DIR, 'rh_effectifs.csv'), 'utf-8')
	);
	const mutuelleAdherents = parseMutuelleAdherentsCsv(
		readFileSync(resolve(DATA_DIR, 'mutuelle_adherents.csv'), 'utf-8')
	);
	const prestationsSante = parsePrestationsSanteCsv(
		readFileSync(resolve(DATA_DIR, 'prestations_sante.csv'), 'utf-8')
	);
	const habilitations = parseHabilitationsCsv(
		readFileSync(resolve(DATA_DIR, 'habilitations.csv'), 'utf-8')
	);
	const incidentsDora = parseIncidentsDoraCsv(
		readFileSync(resolve(DATA_DIR, 'incidents_dora.csv'), 'utf-8')
	);

	it('charge exactement les volumétries générées par scripts/generate_data.py', () => {
		expect(rhEffectifs).toHaveLength(1200);
		expect(mutuelleAdherents).toHaveLength(1996);
		expect(prestationsSante).toHaveLength(4520);
		expect(habilitations).toHaveLength(1326);
		expect(incidentsDora).toHaveLength(28);
	});

	it('retrouve les anomalies injectées dans dataQuality.ts avec un score réaliste /100', () => {
		const dq = runDataQualityChecks({ rhEffectifs, mutuelleAdherents, prestationsSante });

		expect(dq.scores.global).toBeGreaterThan(90);
		expect(dq.scores.global).toBeLessThan(100);

		const countByCode = (code: string): number =>
			dq.anomalies.filter((a) => a.codeRegle === code).length;

		// NIR manquants (DQ_COMP_01) + NIR mal formatés (DQ_VAL_01) = 28 anomalies NIR injectées
		expect(countByCode('DQ_COMP_01') + countByCode('DQ_VAL_01')).toBe(28);
		// 15 doublons d'adhérents injectés
		expect(countByCode('DQ_UNIC_01')).toBe(15);
		// 20 doublons de prestations injectés
		expect(countByCode('DQ_UNIC_02')).toBe(20);
		// Au moins les 32 sur-remboursements injectés (+ éventuels doublons d'une ligne sur-remboursée)
		expect(countByCode('DQ_VAL_02')).toBeGreaterThanOrEqual(32);
		// Au moins les 25 salariés sortis encore actifs en mutuelle
		expect(countByCode('DQ_COH_01')).toBeGreaterThanOrEqual(25);
		// 10 ayants droit avec id_ouvrant_droit inexistant
		expect(countByCode('DQ_COH_02')).toBe(10);
		// 10 ayants droit actifs rattachés à un ouvrant droit radié
		expect(countByCode('DQ_COH_03')).toBe(10);
		// Au moins les 25 soins avant adhésion
		expect(countByCode('DQ_COH_04')).toBeGreaterThanOrEqual(25);
	});

	it('retrouve les anomalies IAM injectées dans accessAudit.ts', () => {
		const iam = auditHabilitations(habilitations, rhEffectifs, {
			referenceDate: '2026-12-20',
			maxReviewAgeDays: 90
		});

		// 20 sortis + 8 matricules inconnus (plus éventuels doublons parmi ces lignes)
		expect(iam.kpis.orphelinsSortis).toBeGreaterThanOrEqual(20);
		expect(iam.kpis.orphelinsInconnus).toBeGreaterThanOrEqual(8);
		expect(iam.kpis.accesExcessifsSante).toBeGreaterThanOrEqual(22);
		expect(iam.kpis.revuesEchues).toBeGreaterThanOrEqual(15);
		expect(iam.kpis.doublonsActifs).toBeGreaterThanOrEqual(10);
	});

	it('identifie exactement les 3 incidents majeurs DORA dans doraEngine.ts', () => {
		const dora = evaluateDoraIncidents(incidentsDora);

		expect(dora.kpis.incidentsMajeurs).toBe(3);
		expect(dora.kpis.incidentsMineurs).toBe(25);

		const majeursIds = dora.incidents
			.filter((i) => i.qualification === 'Majeur')
			.map((i) => i.id_incident)
			.sort();
		expect(majeursIds).toEqual(['INC-2026-026', 'INC-2026-027', 'INC-2026-028']);
	});
});
