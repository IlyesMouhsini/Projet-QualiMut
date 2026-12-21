import { describe, expect, it } from 'vitest';
import { isValidNirMasque, runDataQualityChecks } from './dataQuality';
import type { MutuelleAdherentRow, PrestationSanteRow, RhEffectifRow } from './types';

function makeCleanFixture(): {
	rhEffectifs: RhEffectifRow[];
	mutuelleAdherents: MutuelleAdherentRow[];
	prestationsSante: PrestationSanteRow[];
} {
	const rhEffectifs: RhEffectifRow[] = [
		{
			matricule: 'EMP0001',
			nom: 'MARTIN',
			prenom: 'Clara',
			statut_rh: 'Actif',
			date_entree: '2020-01-10',
			date_sortie: '',
			entite: 'IT & Digital'
		},
		{
			matricule: 'EMP0002',
			nom: 'DUPONT',
			prenom: 'Jean',
			statut_rh: 'Retraité',
			date_entree: '1992-04-01',
			date_sortie: '2025-06-30',
			entite: 'Banque de Détail'
		},
		{
			matricule: 'EMP0003',
			nom: 'BERNARD',
			prenom: 'Lucas',
			statut_rh: 'Sorti',
			date_entree: '2021-03-01',
			date_sortie: '2025-11-30',
			entite: 'Risques & Conformité'
		}
	];

	const mutuelleAdherents: MutuelleAdherentRow[] = [
		{
			id_adherent: 'ADH00001',
			matricule: 'EMP0001',
			nir_masque: '2 90 05 75 *** *** 42',
			type_beneficiaire: 'OuvrantDroit',
			id_ouvrant_droit: '',
			statut_mutuelle: 'Actif',
			date_adhesion: '2020-01-15',
			formule: 'Confort'
		},
		{
			id_adherent: 'ADH00002',
			matricule: 'EMP0001',
			nir_masque: '1 18 09 75 *** *** 11',
			type_beneficiaire: 'AyantDroit',
			id_ouvrant_droit: 'ADH00001',
			statut_mutuelle: 'Actif',
			date_adhesion: '2020-02-01',
			formule: 'Confort'
		},
		{
			// Retraité resté Actif en mutuelle (Loi Evin) : cas légitime
			id_adherent: 'ADH00003',
			matricule: 'EMP0002',
			nir_masque: '1 62 11 69 *** *** 84',
			type_beneficiaire: 'OuvrantDroit',
			id_ouvrant_droit: '',
			statut_mutuelle: 'Actif',
			date_adhesion: '1992-04-15',
			formule: 'Retraite Evin'
		},
		{
			id_adherent: 'ADH00004',
			matricule: 'EMP0003',
			nir_masque: '1 88 03 33 *** *** 19',
			type_beneficiaire: 'OuvrantDroit',
			id_ouvrant_droit: '',
			statut_mutuelle: 'Radié',
			date_adhesion: '2021-03-10',
			formule: 'Essentielle'
		}
	];

	const prestationsSante: PrestationSanteRow[] = [
		{
			id_prestation: 'PREST00001',
			id_adherent: 'ADH00001',
			date_soins: '2026-03-12',
			acte: 'Consultation généraliste',
			frais_reel: 28.96,
			remboursement_secu: 18.14,
			remboursement_mutuelle: 10.82 // Exactement 100 % des frais réels (test précision flottante)
		}
	];

	return { rhEffectifs, mutuelleAdherents, prestationsSante };
}

describe('dataQuality — validation unitaire des règles DAMA', () => {
	it('retourne un score de 100/100 et aucune anomalie sur un jeu sain (y compris Retraité Loi Evin et remboursement à 100%)', () => {
		const report = runDataQualityChecks(makeCleanFixture());

		expect(report.resume.totalAnomalies).toBe(0);
		expect(report.scores).toEqual({
			global: 100,
			completude: 100,
			unicite: 100,
			validite: 100,
			coherence: 100
		});
		expect(report.resume.montantInduEstime).toBe(0);
	});

	it('valide correctement les formats de NIR masqués', () => {
		expect(isValidNirMasque('1 85 04 75 *** *** 42')).toBe(true);
		expect(isValidNirMasque('2 92 12 2A *** *** 07')).toBe(true);
		expect(isValidNirMasque('9 85 04 75 *** *** 42')).toBe(false);
		expect(isValidNirMasque('1 85 13 75 *** *** 42')).toBe(false);
		expect(isValidNirMasque('1 85 00 75 *** *** 42')).toBe(false);
		expect(isValidNirMasque('1 85 04 XX *** *** AB')).toBe(false);
		expect(isValidNirMasque('1 90 07 69 ***')).toBe(false);
		expect(isValidNirMasque('')).toBe(false);
	});

	it('détecte les anomalies de Complétude (NIR manquant, date_sortie manquante, id_ouvrant_droit manquant)', () => {
		const fixture = makeCleanFixture();
		fixture.mutuelleAdherents[0]!.nir_masque = '';
		fixture.mutuelleAdherents[1]!.id_ouvrant_droit = '';
		fixture.rhEffectifs[2]!.date_sortie = '';

		const report = runDataQualityChecks(fixture);
		const codes = report.anomalies.map((a) => a.codeRegle);

		expect(codes).toContain('DQ_COMP_01');
		expect(codes).toContain('DQ_COMP_03');
		expect(codes).toContain('DQ_COMP_04');
		expect(report.scores.completude).toBeLessThan(100);
	});

	it("détecte les doublons d'adhérents (DQ_UNIC_01) et de prestations santé (DQ_UNIC_02)", () => {
		const fixture = makeCleanFixture();
		fixture.mutuelleAdherents.push({
			...fixture.mutuelleAdherents[0]!,
			id_adherent: 'ADH00999'
		});
		fixture.prestationsSante.push({
			...fixture.prestationsSante[0]!,
			id_prestation: 'PREST00999'
		});

		const report = runDataQualityChecks(fixture);
		const dupAdh = report.anomalies.find((a) => a.codeRegle === 'DQ_UNIC_01');
		const dupPrest = report.anomalies.find((a) => a.codeRegle === 'DQ_UNIC_02');

		expect(dupAdh).toBeDefined();
		expect(dupAdh?.gravite).toBe('Majeure');
		expect(dupPrest).toBeDefined();
		expect(dupPrest?.gravite).toBe('Critique');
		expect(dupPrest?.impactFinancierEstime).toBe(10.82);
		expect(report.scores.unicite).toBeLessThan(100);
	});

	it('détecte les NIR mal formatés (DQ_VAL_01) et les sur-remboursements > frais réels (DQ_VAL_02)', () => {
		const fixture = makeCleanFixture();
		fixture.mutuelleAdherents[0]!.nir_masque = '9 85 19 75 *** *** 42';
		fixture.prestationsSante[0] = {
			id_prestation: 'PREST00001',
			id_adherent: 'ADH00001',
			date_soins: '2026-03-12',
			acte: 'Optique - Verres & Monture',
			frais_reel: 200,
			remboursement_secu: 50,
			remboursement_mutuelle: 185.5 // Dépassement de 35.50 €
		};

		const report = runDataQualityChecks(fixture);
		const badNir = report.anomalies.find((a) => a.codeRegle === 'DQ_VAL_01');
		const surRemb = report.anomalies.find((a) => a.codeRegle === 'DQ_VAL_02');

		expect(badNir?.gravite).toBe('Mineure');
		expect(surRemb?.gravite).toBe('Critique');
		expect(surRemb?.impactFinancierEstime).toBe(35.5);
		expect(report.resume.montantInduEstime).toBe(35.5);
	});

	it('détecte les incohérences inter-fichiers : salarié sorti actif, ayants droit orphelins et soins avant adhésion', () => {
		const fixture = makeCleanFixture();
		// 1. Salarié sorti (EMP0003) resté Actif en mutuelle
		fixture.mutuelleAdherents[3]!.statut_mutuelle = 'Actif';

		// 2. Ayant droit orphelin avec id_ouvrant_droit inexistant
		fixture.mutuelleAdherents.push({
			id_adherent: 'ADH00500',
			matricule: 'EMP0001',
			nir_masque: '2 15 06 75 *** *** 23',
			type_beneficiaire: 'AyantDroit',
			id_ouvrant_droit: 'ADH99999',
			statut_mutuelle: 'Actif',
			date_adhesion: '2022-01-01',
			formule: 'Confort'
		});

		// 3. Ayant droit Actif rattaché à un ouvrant droit Radié
		fixture.mutuelleAdherents.push({
			id_adherent: 'ADH00600',
			matricule: 'EMP0001',
			nir_masque: '1 81 04 44 *** *** 52',
			type_beneficiaire: 'OuvrantDroit',
			id_ouvrant_droit: '',
			statut_mutuelle: 'Radié',
			date_adhesion: '2019-01-01',
			formule: 'Essentielle'
		});
		fixture.mutuelleAdherents.push({
			id_adherent: 'ADH00601',
			matricule: 'EMP0001',
			nir_masque: '2 12 08 44 *** *** 31',
			type_beneficiaire: 'AyantDroit',
			id_ouvrant_droit: 'ADH00600',
			statut_mutuelle: 'Actif',
			date_adhesion: '2019-06-01',
			formule: 'Essentielle'
		});

		// 4. Soins antérieurs à la date d'adhésion (2020-01-15)
		fixture.prestationsSante[0]!.date_soins = '2019-11-20';

		const report = runDataQualityChecks(fixture);
		const codes = report.anomalies.map((a) => a.codeRegle);

		expect(codes).toContain('DQ_COH_01');
		expect(codes).toContain('DQ_COH_02');
		expect(codes).toContain('DQ_COH_03');
		expect(codes).toContain('DQ_COH_04');
		expect(report.scores.coherence).toBeLessThan(100);
	});
});
