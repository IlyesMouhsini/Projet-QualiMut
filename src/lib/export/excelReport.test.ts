import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';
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
} from '$lib/engine';
import { buildCommitteeWorkbook } from './excelReport';

const DATA_DIR = resolve(process.cwd(), 'static/data');

describe('excelReport — Export Comité .xlsx (4 onglets SheetJS)', () => {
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

	const dataQualityReport = runDataQualityChecks({
		rhEffectifs,
		mutuelleAdherents,
		prestationsSante
	});
	const accessReport = auditHabilitations(habilitations, rhEffectifs);
	const doraReport = evaluateDoraIncidents(incidentsDora);

	it('génère exactement les 4 onglets comité avec les bonnes volumétries', () => {
		const wb = buildCommitteeWorkbook({
			datasetMode: 'demo',
			privacyMode: false,
			rhEffectifs,
			mutuelleAdherents,
			prestationsSante,
			habilitations,
			dataQualityReport,
			baselineAccessReport: accessReport,
			accessReport,
			doraReport,
			iamDecisions: {}
		});

		expect(wb.SheetNames).toEqual([
			'Synthese_KPIs',
			'Anomalies_Referentiel',
			'Revue_Habilitations',
			'Registre_DORA'
		]);

		const synthese = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Synthese_KPIs']!);
		const anomalies = XLSX.utils.sheet_to_json<Record<string, unknown>>(
			wb.Sheets['Anomalies_Referentiel']!
		);
		const habs = XLSX.utils.sheet_to_json<Record<string, unknown>>(
			wb.Sheets['Revue_Habilitations']!
		);
		const dora = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Registre_DORA']!);

		expect(synthese.length).toBeGreaterThanOrEqual(15);
		expect(anomalies).toHaveLength(dataQualityReport.anomalies.length);
		expect(habs).toHaveLength(accessReport.anomalies.length);
		expect(dora).toHaveLength(28);
	});

	it('respecte le Mode Discrétion RGPD dans les onglets exportés', () => {
		const wb = buildCommitteeWorkbook({
			datasetMode: 'demo',
			privacyMode: true,
			rhEffectifs,
			mutuelleAdherents,
			prestationsSante,
			habilitations,
			dataQualityReport,
			baselineAccessReport: accessReport,
			accessReport,
			doraReport,
			iamDecisions: {}
		});

		const anomalies = XLSX.utils.sheet_to_json<Record<string, string>>(
			wb.Sheets['Anomalies_Referentiel']!
		);
		const withNir = anomalies.find((r) => r['NIR_Masque'] && r['NIR_Masque'] !== '—');
		expect(withNir?.['NIR_Masque']).toBe('• •• •• •• ••• ••• ••');

		const withName = anomalies.find((r) => r['Collaborateur'] && r['Collaborateur'] !== '—');
		expect(withName?.['Collaborateur']).toContain('••••');
	});
});
