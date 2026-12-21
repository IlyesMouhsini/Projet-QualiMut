import { describe, expect, it } from 'vitest';
import { auditHabilitations, daysBetweenIsoDates } from './accessAudit';
import type { HabilitationRow, RhEffectifRow } from './types';

const RH_FIXTURE: RhEffectifRow[] = [
	{
		matricule: 'EMP0001',
		nom: 'MARTIN',
		prenom: 'Alice',
		statut_rh: 'Actif',
		date_entree: '2021-01-15',
		date_sortie: '',
		entite: 'IT & Digital'
	},
	{
		matricule: 'EMP0002',
		nom: 'MOREAU',
		prenom: 'Thomas',
		statut_rh: 'Sorti',
		date_entree: '2019-03-01',
		date_sortie: '2026-06-30',
		entite: 'Finance & Comptabilité'
	}
];

describe('accessAudit — contrôle IAM, RGPD santé et revues > 90 jours', () => {
	it('calcule exactement les écarts de jours en UTC sans dérive de fuseau horaire', () => {
		expect(daysBetweenIsoDates('2026-09-21', '2026-12-20')).toBe(90);
		expect(daysBetweenIsoDates('2026-09-20', '2026-12-20')).toBe(91);
		expect(daysBetweenIsoDates('invalide', '2026-12-20')).toBeNull();
	});

	it('retourne 100/100 pour des habilitations actives légitimes et ignore les accès déjà révoqués', () => {
		const habilitations: HabilitationRow[] = [
			{
				matricule: 'EMP0001',
				outil: 'SI_Gestion_Mutuelle',
				role: 'Gestionnaire Prestations',
				acces_donnees_sante: 'Oui',
				date_attribution: '2024-01-10',
				derniere_revue: '2026-09-21', // Exactement 90 jours avant le 2026-12-20 -> conforme
				statut_acces: 'Actif'
			},
			{
				matricule: 'EMP0002',
				outil: 'ERP_Finance',
				role: 'Comptable',
				acces_donnees_sante: 'Non',
				date_attribution: '2020-02-01',
				derniere_revue: '2026-06-30',
				statut_acces: 'Révoqué' // Déjà révoqué -> conforme
			}
		];

		const report = auditHabilitations(habilitations, RH_FIXTURE, {
			referenceDate: '2026-12-20',
			maxReviewAgeDays: 90
		});

		expect(report.scoreConformiteIam).toBe(100);
		expect(report.anomalies).toHaveLength(0);
		expect(report.kpis.habilitationsActives).toBe(1);
	});

	it('détecte les comptes orphelins (salarié sorti encore actif et matricule inconnu du RH)', () => {
		const habilitations: HabilitationRow[] = [
			{
				matricule: 'EMP0002', // Sorti
				outil: 'ERP_Finance',
				role: 'Comptable',
				acces_donnees_sante: 'Non',
				date_attribution: '2022-05-10',
				derniere_revue: '2026-11-15',
				statut_acces: 'Actif'
			},
			{
				matricule: 'EXT9001', // Absent du RH
				outil: 'CRM_Relation_Adherents',
				role: 'Consultant Externe',
				acces_donnees_sante: 'Non',
				date_attribution: '2025-04-01',
				derniere_revue: '2026-11-15',
				statut_acces: 'Actif'
			}
		];

		const report = auditHabilitations(habilitations, RH_FIXTURE, { referenceDate: '2026-12-20' });

		expect(report.kpis.comptesOrphelins).toBe(2);
		expect(report.kpis.orphelinsSortis).toBe(1);
		expect(report.kpis.orphelinsInconnus).toBe(1);
		expect(report.anomalies.map((a) => a.codeRegle)).toEqual([
			'HAB_ORPH_SORTI',
			'HAB_ORPH_INCONNU'
		]);
	});

	it("détecte les accès excessifs aux données de santé, les revues échues (> 90j ou vides) et les doublons d'accès", () => {
		const habilitations: HabilitationRow[] = [
			{
				matricule: 'EMP0001',
				outil: 'Entrepot_Donnees_Sante',
				role: 'Stagiaire Communication', // Rôle non autorisé pour les données de santé
				acces_donnees_sante: 'Oui',
				date_attribution: '2025-01-10',
				derniere_revue: '2026-09-20', // 91 jours -> revue échue (> 90j)
				statut_acces: 'Actif'
			},
			{
				matricule: 'EMP0001',
				outil: 'ERP_Finance',
				role: 'Comptable',
				acces_donnees_sante: 'Non',
				date_attribution: '2026-01-01',
				derniere_revue: '', // Jamais revu -> revue échue
				statut_acces: 'Actif'
			},
			{
				// Doublon exact du précédent
				matricule: 'EMP0001',
				outil: 'ERP_Finance',
				role: 'Comptable',
				acces_donnees_sante: 'Non',
				date_attribution: '2026-01-01',
				derniere_revue: '2026-12-01',
				statut_acces: 'Actif'
			}
		];

		const report = auditHabilitations(habilitations, RH_FIXTURE, {
			referenceDate: '2026-12-20',
			maxReviewAgeDays: 90
		});

		expect(report.kpis.accesExcessifsSante).toBe(1);
		expect(report.kpis.revuesEchues).toBe(2);
		expect(report.kpis.doublonsActifs).toBe(1);
		expect(report.scoreConformiteIam).toBe(0);
	});
});
