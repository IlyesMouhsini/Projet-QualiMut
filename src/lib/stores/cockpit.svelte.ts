import {
	auditHabilitations,
	DEFAULT_DORA_THRESHOLDS,
	DEFAULT_REFERENCE_DATE,
	evaluateDoraIncidents,
	parseCsvRecords,
	parseHabilitationsCsv,
	parseIncidentsDoraCsv,
	parseMutuelleAdherentsCsv,
	parsePrestationsSanteCsv,
	parseRhEffectifsCsv,
	runDataQualityChecks,
	type DoraThresholds,
	type HabilitationRow,
	type IncidentDoraRow,
	type MutuelleAdherentRow,
	type PrestationSanteRow,
	type RhEffectifRow
} from '$lib/engine';
import { buildPrivacyNamePairs, formatNir, formatPersonName, scrubFreeText } from '$lib/utils/privacy';

export type IamReviewDecision = 'revoke' | 'restrict_health' | 'approve';

export type CsvSlotKey =
	| 'rh_effectifs'
	| 'mutuelle_adherents'
	| 'prestations_sante'
	| 'habilitations'
	| 'incidents_dora';

export interface ImportSummary {
	importedSlots: Array<{ slot: CsvSlotKey; fileName: string; rowCount: number }>;
	rejectedFiles: Array<{ fileName: string; reason: string }>;
}

const DEMO_PATHS: Record<CsvSlotKey, string> = {
	rh_effectifs: '/data/rh_effectifs.csv',
	mutuelle_adherents: '/data/mutuelle_adherents.csv',
	prestations_sante: '/data/prestations_sante.csv',
	habilitations: '/data/habilitations.csv',
	incidents_dora: '/data/incidents_dora.csv'
};

const REQUIRED_HEADERS: Record<CsvSlotKey, string[]> = {
	rh_effectifs: ['matricule', 'nom', 'prenom', 'statut_rh', 'date_entree', 'entite'],
	mutuelle_adherents: [
		'id_adherent',
		'matricule',
		'nir_masque',
		'type_beneficiaire',
		'statut_mutuelle',
		'date_adhesion'
	],
	prestations_sante: [
		'id_prestation',
		'id_adherent',
		'date_soins',
		'acte',
		'frais_reel',
		'remboursement_secu',
		'remboursement_mutuelle'
	],
	habilitations: [
		'matricule',
		'outil',
		'role',
		'acces_donnees_sante',
		'date_attribution',
		'statut_acces'
	],
	incidents_dora: [
		'id_incident',
		'date_debut',
		'duree_minutes',
		'service_impacte',
		'prestataire_tic',
		'adherents_impactes',
		'perte_donnees'
	]
};

function detectCsvSlot(csvText: string): CsvSlotKey | null {
	const firstLine = csvText
		.replace(/^\uFEFF/, '')
		.split(/\r?\n/)[0]
		?.toLowerCase();
	if (!firstLine) return null;

	const cols = new Set(firstLine.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));

	for (const [slot, required] of Object.entries(REQUIRED_HEADERS) as Array<[CsvSlotKey, string[]]>) {
		if (required.every((h) => cols.has(h))) {
			return slot;
		}
	}
	return null;
}

export function makeHabilitationKey(index: number, row: HabilitationRow): string {
	return `${index}::${row.matricule}::${row.outil}::${row.role}`;
}

class CockpitStore {
	// --- État UI global ---
	theme = $state<'dark' | 'light'>('dark');
	privacyMode = $state<boolean>(false);
	importModalOpen = $state<boolean>(false);
	datasetMode = $state<'demo' | 'custom'>('demo');
	importedFileLabels = $state<string[]>([]);
	isLoading = $state<boolean>(true);
	loadError = $state<string | null>(null);

	// --- Données sources (5 tables) ---
	rhEffectifs = $state<RhEffectifRow[]>([]);
	mutuelleAdherents = $state<MutuelleAdherentRow[]>([]);
	prestationsSante = $state<PrestationSanteRow[]>([]);
	habilitations = $state<HabilitationRow[]>([]);
	incidentsDora = $state<IncidentDoraRow[]>([]);

	// --- Simulation interactive de revue des habilitations ---
	iamDecisions = $state<Record<string, IamReviewDecision>>({});

	// --- Simulateur interactif de seuils DORA ---
	doraThresholds = $state<DoraThresholds>({ ...DEFAULT_DORA_THRESHOLDS });

	// --- Index rapides pour l'inspection croisée ---
	rhByMatricule = $derived.by(() => {
		const map = new Map<string, RhEffectifRow>();
		for (const row of this.rhEffectifs) {
			map.set(row.matricule, row);
		}
		return map;
	});

	adherentById = $derived.by(() => {
		const map = new Map<string, MutuelleAdherentRow>();
		for (const row of this.mutuelleAdherents) {
			if (!map.has(row.id_adherent)) {
				map.set(row.id_adherent, row);
			}
		}
		return map;
	});

	adherentsByMatricule = $derived.by(() => {
		const map = new Map<string, MutuelleAdherentRow[]>();
		for (const row of this.mutuelleAdherents) {
			const list = map.get(row.matricule) ?? [];
			list.push(row);
			map.set(row.matricule, list);
		}
		return map;
	});

	prestationById = $derived.by(() => {
		const map = new Map<string, PrestationSanteRow>();
		for (const row of this.prestationsSante) {
			if (!map.has(row.id_prestation)) {
				map.set(row.id_prestation, row);
			}
		}
		return map;
	});

	privacyNamePairs = $derived(buildPrivacyNamePairs(this.rhEffectifs));

	// --- Habilitations après application des décisions de revue simulées ---
	simulatedHabilitations = $derived.by(() => {
		const decisions = this.iamDecisions;
		return this.habilitations.map((row, idx) => {
			const key = makeHabilitationKey(idx, row);
			const decision = decisions[key];
			if (!decision) return row;

			if (decision === 'revoke') {
				return {
					...row,
					statut_acces: 'Révoqué' as const,
					derniere_revue: DEFAULT_REFERENCE_DATE
				};
			}
			if (decision === 'restrict_health') {
				return {
					...row,
					acces_donnees_sante: 'Non' as const,
					derniere_revue: DEFAULT_REFERENCE_DATE
				};
			}
			return {
				...row,
				derniere_revue: DEFAULT_REFERENCE_DATE
			};
		});
	});

	// --- Rapports réactifs des 3 moteurs métier ---
	dataQualityReport = $derived(
		runDataQualityChecks({
			rhEffectifs: this.rhEffectifs,
			mutuelleAdherents: this.mutuelleAdherents,
			prestationsSante: this.prestationsSante
		})
	);

	baselineAccessReport = $derived(auditHabilitations(this.habilitations, this.rhEffectifs));

	accessReport = $derived(auditHabilitations(this.simulatedHabilitations, this.rhEffectifs));

	doraReport = $derived(evaluateDoraIncidents(this.incidentsDora, this.doraThresholds));

	iamDecisionsCount = $derived(Object.keys(this.iamDecisions).length);

	// --- Actions Thème & RGPD ---
	initTheme(): void {
		if (typeof document === 'undefined') return;
		const isDark = document.documentElement.classList.contains('dark');
		this.theme = isDark ? 'dark' : 'light';
	}

	toggleTheme(): void {
		this.theme = this.theme === 'dark' ? 'light' : 'dark';
		if (typeof document !== 'undefined') {
			document.documentElement.classList.toggle('dark', this.theme === 'dark');
			try {
				localStorage.setItem('qualimut-theme', this.theme);
			} catch {
				// Ignore storage errors in restricted browsing modes
			}
		}
	}

	togglePrivacyMode(): void {
		this.privacyMode = !this.privacyMode;
	}

	displayPerson(prenom: string, nom: string): string {
		return formatPersonName(prenom, nom, this.privacyMode);
	}

	displayPersonByMatricule(matricule: string): string {
		const rh = this.rhByMatricule.get(matricule);
		if (!rh) return 'Hors référentiel RH';
		return formatPersonName(rh.prenom, rh.nom, this.privacyMode);
	}

	displayNir(nir: string): string {
		return formatNir(nir, this.privacyMode);
	}

	displayText(text: string): string {
		return scrubFreeText(text, this.privacyMode, this.privacyNamePairs);
	}

	// --- Actions Revue IAM ---
	setIamDecision(key: string, decision: IamReviewDecision | null): void {
		const next = { ...this.iamDecisions };
		if (decision === null) {
			delete next[key];
		} else {
			next[key] = decision;
		}
		this.iamDecisions = next;
	}

	bulkApplyIamDecisions(entries: Array<{ key: string; decision: IamReviewDecision }>): void {
		const next = { ...this.iamDecisions };
		for (const { key, decision } of entries) {
			next[key] = decision;
		}
		this.iamDecisions = next;
	}

	resetIamDecisions(): void {
		this.iamDecisions = {};
	}

	// --- Actions Simulateur DORA ---
	resetDoraThresholds(): void {
		this.doraThresholds = { ...DEFAULT_DORA_THRESHOLDS };
	}

	// --- Chargement Mode Démo (1 clic / ouverture initiale) ---
	async loadDemoDataset(): Promise<void> {
		this.isLoading = true;
		this.loadError = null;
		try {
			const [rhRes, adhRes, prestRes, habRes, doraRes] = await Promise.all([
				fetch(DEMO_PATHS.rh_effectifs),
				fetch(DEMO_PATHS.mutuelle_adherents),
				fetch(DEMO_PATHS.prestations_sante),
				fetch(DEMO_PATHS.habilitations),
				fetch(DEMO_PATHS.incidents_dora)
			]);

			if (!rhRes.ok || !adhRes.ok || !prestRes.ok || !habRes.ok || !doraRes.ok) {
				throw new Error('Impossible de charger les fichiers CSV du Mode Démo dans /data/.');
			}

			const [rhCsv, adhCsv, prestCsv, habCsv, doraCsv] = await Promise.all([
				rhRes.text(),
				adhRes.text(),
				prestRes.text(),
				habRes.text(),
				doraRes.text()
			]);

			this.rhEffectifs = parseRhEffectifsCsv(rhCsv);
			this.mutuelleAdherents = parseMutuelleAdherentsCsv(adhCsv);
			this.prestationsSante = parsePrestationsSanteCsv(prestCsv);
			this.habilitations = parseHabilitationsCsv(habCsv);
			this.incidentsDora = parseIncidentsDoraCsv(doraCsv);

			this.iamDecisions = {};
			this.datasetMode = 'demo';
			this.importedFileLabels = [];
		} catch (err) {
			this.loadError = err instanceof Error ? err.message : 'Erreur inconnue au chargement CSV.';
		} finally {
			this.isLoading = false;
		}
	}

	// --- Import local de CSV dans le navigateur (0 serveur) ---
	async importCustomFiles(files: File[]): Promise<ImportSummary> {
		const importedSlots: ImportSummary['importedSlots'] = [];
		const rejectedFiles: ImportSummary['rejectedFiles'] = [];

		for (const file of files) {
			const text = await file.text();
			const slot = detectCsvSlot(text);
			if (!slot) {
				rejectedFiles.push({
					fileName: file.name,
					reason:
						'En-têtes CSV non reconnus (attendus : rh_effectifs, mutuelle_adherents, prestations_sante, habilitations ou incidents_dora).'
				});
				continue;
			}

			const rawCount = parseCsvRecords(text).length;
			if (rawCount === 0) {
				rejectedFiles.push({
					fileName: file.name,
					reason: 'Le fichier CSV ne contient aucune ligne de données.'
				});
				continue;
			}

			if (slot === 'rh_effectifs') {
				this.rhEffectifs = parseRhEffectifsCsv(text);
			} else if (slot === 'mutuelle_adherents') {
				this.mutuelleAdherents = parseMutuelleAdherentsCsv(text);
			} else if (slot === 'prestations_sante') {
				this.prestationsSante = parsePrestationsSanteCsv(text);
			} else if (slot === 'habilitations') {
				this.habilitations = parseHabilitationsCsv(text);
			} else if (slot === 'incidents_dora') {
				this.incidentsDora = parseIncidentsDoraCsv(text);
			}

			importedSlots.push({ slot, fileName: file.name, rowCount: rawCount });
		}

		if (importedSlots.length > 0) {
			this.iamDecisions = {};
			this.datasetMode = 'custom';
			this.importedFileLabels = importedSlots.map((s) => `${s.fileName} (${s.rowCount})`);
		}

		return { importedSlots, rejectedFiles };
	}
}

export const cockpit = new CockpitStore();
