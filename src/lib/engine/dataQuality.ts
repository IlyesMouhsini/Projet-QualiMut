import type {
	GraviteAnomalie,
	MutuelleAdherentRow,
	PrestationSanteRow,
	RhEffectifRow
} from './types';

export type DimensionQualite = 'Complétude' | 'Unicité' | 'Validité' | 'Cohérence';

export type CodeRegleQualite =
	| 'DQ_COMP_01'
	| 'DQ_COMP_02'
	| 'DQ_COMP_03'
	| 'DQ_COMP_04'
	| 'DQ_UNIC_01'
	| 'DQ_UNIC_02'
	| 'DQ_VAL_01'
	| 'DQ_VAL_02'
	| 'DQ_COH_01'
	| 'DQ_COH_02'
	| 'DQ_COH_03'
	| 'DQ_COH_04'
	| 'DQ_COH_05';

export interface DataQualityAnomaly {
	id: string;
	codeRegle: CodeRegleQualite;
	dimension: DimensionQualite;
	gravite: GraviteAnomalie;
	source: 'RH' | 'Mutuelle' | 'Prestations' | 'RH ↔ Mutuelle' | 'Mutuelle ↔ Prestations';
	identifiantCible: string;
	regleViolee: string;
	detail: string;
	actionCorrective: string;
	impactFinancierEstime?: number;
}

export interface DataQualityScores {
	global: number;
	completude: number;
	unicite: number;
	validite: number;
	coherence: number;
}

export interface DataQualityReport {
	scores: DataQualityScores;
	resume: {
		totalAnomalies: number;
		critiques: number;
		majeures: number;
		mineures: number;
		parDimension: Record<DimensionQualite, number>;
		montantInduEstime: number;
	};
	anomalies: DataQualityAnomaly[];
}

/**
 * Format attendu du NIR masqué :
 * [1|2] AA MM DD *** *** CC
 * - Sexe : 1 ou 2
 * - Année : 00..99
 * - Mois : 01..12 (ou 20..42 / 62..63 hors périmètre standard, ici 01..12)
 * - Département : 01..95, 2A, 2B, 97, 98, 99
 * - Clé : 01..97
 */
const NIR_MASQUE_REGEX =
	/^[12] \d{2} (0[1-9]|1[0-2]) (0[1-9]|[1-8]\d|9[0-5]|9[7-9]|2[AB]) \*\*\* \*\*\* (0[1-9]|[1-8]\d|9[0-7])$/;

export function isValidNirMasque(nir: string): boolean {
	return NIR_MASQUE_REGEX.test(nir.trim());
}

function round1(value: number): number {
	return Math.round(value * 10) / 10;
}

function round2(value: number): number {
	return Math.round(value * 100) / 100;
}

function computeDimensionScore(totalAudited: number, failedEntityKeys: Set<string>): number {
	if (totalAudited <= 0) return 100;
	const validCount = Math.max(0, totalAudited - failedEntityKeys.size);
	return round1((validCount / totalAudited) * 100);
}

/**
 * Exécute l'ensemble des contrôles de qualité de données inter-fichiers
 * (RH vs Mutuelle vs Prestations) et calcule le score DAMA /100.
 */
export function runDataQualityChecks(input: {
	rhEffectifs: RhEffectifRow[];
	mutuelleAdherents: MutuelleAdherentRow[];
	prestationsSante: PrestationSanteRow[];
}): DataQualityReport {
	const { rhEffectifs, mutuelleAdherents, prestationsSante } = input;
	const anomalies: DataQualityAnomaly[] = [];
	let seq = 1;
	let montantInduEstime = 0;

	const failedCompletude = new Set<string>();
	const failedUnicite = new Set<string>();
	const failedValidite = new Set<string>();
	const failedCoherence = new Set<string>();

	const nextId = (): string => `DQ-${String(seq++).padStart(4, '0')}`;

	// Indexation RH par matricule
	const rhByMatricule = new Map<string, RhEffectifRow>();
	for (const rh of rhEffectifs) {
		rhByMatricule.set(rh.matricule, rh);

		if ((rh.statut_rh === 'Sorti' || rh.statut_rh === 'Retraité') && !rh.date_sortie.trim()) {
			failedCompletude.add(`RH:${rh.matricule}`);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COMP_03',
				dimension: 'Complétude',
				gravite: 'Mineure',
				source: 'RH',
				identifiantCible: rh.matricule,
				regleViolee: 'Date de sortie RH obligatoire pour un collaborateur Sorti ou Retraité',
				detail: `Le matricule ${rh.matricule} a le statut "${rh.statut_rh}" sans date_sortie renseignée.`,
				actionCorrective: 'Compléter la date de départ effective dans le SIRH.'
			});
		}
	}

	// Indexation Adhérents Mutuelle
	const adherentById = new Map<string, MutuelleAdherentRow>();
	const ouvrantById = new Map<string, MutuelleAdherentRow>();
	const seenAdherentIds = new Set<string>();
	const seenOuvrantMatricules = new Map<string, string>();
	const seenValidNirs = new Map<string, string>();

	for (let idx = 0; idx < mutuelleAdherents.length; idx++) {
		const adh = mutuelleAdherents[idx];
		if (!adh) continue;
		const rowKey = `ADH_ROW:${idx}:${adh.id_adherent}`;

		// Premier enregistrement conservé comme référence
		if (!adherentById.has(adh.id_adherent)) {
			adherentById.set(adh.id_adherent, adh);
		}
		if (adh.type_beneficiaire === 'OuvrantDroit' && !ouvrantById.has(adh.id_adherent)) {
			ouvrantById.set(adh.id_adherent, adh);
		}

		// --- 1. COMPLÉTUDE ADHÉRENTS ---
		if (!adh.nir_masque.trim()) {
			failedCompletude.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COMP_01',
				dimension: 'Complétude',
				gravite: 'Majeure',
				source: 'Mutuelle',
				identifiantCible: adh.id_adherent,
				regleViolee: 'NIR masqué obligatoire pour tout bénéficiaire mutuelle',
				detail: `L'adhérent ${adh.id_adherent} (${adh.matricule}) ne possède aucun NIR renseigné, bloquant la télétransmission NOEMIE.`,
				actionCorrective:
					"Collecter l'attestation de droits Assurance Maladie et renseigner le NIR du bénéficiaire."
			});
		}

		if (!adh.matricule.trim() || !adh.date_adhesion.trim() || !adh.formule.trim()) {
			failedCompletude.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COMP_02',
				dimension: 'Complétude',
				gravite: 'Majeure',
				source: 'Mutuelle',
				identifiantCible: adh.id_adherent || `Ligne ${idx + 1}`,
				regleViolee: "Champs contractuels obligatoires (matricule, date d'adhésion, formule)",
				detail: `Fiche adhérent ${adh.id_adherent} incomplète (matricule, date_adhesion ou formule vide).`,
				actionCorrective: "Compléter les métadonnées d'affiliation dans le SI de gestion mutuelle."
			});
		}

		if (adh.type_beneficiaire === 'AyantDroit' && !adh.id_ouvrant_droit.trim()) {
			failedCompletude.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COMP_04',
				dimension: 'Complétude',
				gravite: 'Majeure',
				source: 'Mutuelle',
				identifiantCible: adh.id_adherent,
				regleViolee: "Identifiant de l'ouvrant droit obligatoire pour un ayant droit",
				detail: `L'ayant droit ${adh.id_adherent} n'a aucun id_ouvrant_droit renseigné.`,
				actionCorrective: "Rattacher l'ayant droit à la fiche de son ouvrant droit principal ou le radier."
			});
		}

		// --- 2. VALIDITÉ NIR ---
		const nirTrimmed = adh.nir_masque.trim();
		const nirIsValid = nirTrimmed !== '' && isValidNirMasque(nirTrimmed);
		if (nirTrimmed !== '' && !nirIsValid) {
			failedValidite.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_VAL_01',
				dimension: 'Validité',
				gravite: 'Mineure',
				source: 'Mutuelle',
				identifiantCible: adh.id_adherent,
				regleViolee: 'Format réglementaire du NIR invalide (sexe, mois, département ou clé)',
				detail: `Le NIR "${adh.nir_masque}" de l'adhérent ${adh.id_adherent} ne respecte pas la structure INSEE/Sécurité sociale.`,
				actionCorrective: "Corriger la saisie du NIR à partir de l'attestation Vitale du bénéficiaire."
			});
		}

		// --- 3. UNICITÉ ADHÉRENTS ---
		let duplicateReason: string | null = null;
		if (seenAdherentIds.has(adh.id_adherent)) {
			duplicateReason = `Identifiant id_adherent "${adh.id_adherent}" présent plusieurs fois`;
		} else if (
			adh.type_beneficiaire === 'OuvrantDroit' &&
			adh.statut_mutuelle === 'Actif' &&
			seenOuvrantMatricules.has(adh.matricule)
		) {
			const firstId = seenOuvrantMatricules.get(adh.matricule);
			duplicateReason = `Double affiliation OuvrantDroit active pour le matricule ${adh.matricule} (déjà affilié sous ${firstId})`;
		} else if (nirIsValid && seenValidNirs.has(nirTrimmed)) {
			const firstId = seenValidNirs.get(nirTrimmed);
			duplicateReason = `NIR "${nirTrimmed}" déjà rattaché à l'adhérent ${firstId}`;
		}

		seenAdherentIds.add(adh.id_adherent);
		if (
			adh.type_beneficiaire === 'OuvrantDroit' &&
			adh.statut_mutuelle === 'Actif' &&
			!seenOuvrantMatricules.has(adh.matricule)
		) {
			seenOuvrantMatricules.set(adh.matricule, adh.id_adherent);
		}
		if (nirIsValid && !seenValidNirs.has(nirTrimmed)) {
			seenValidNirs.set(nirTrimmed, adh.id_adherent);
		}

		if (duplicateReason !== null) {
			failedUnicite.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_UNIC_01',
				dimension: 'Unicité',
				gravite: 'Majeure',
				source: 'Mutuelle',
				identifiantCible: adh.id_adherent,
				regleViolee: 'Unicité des affiliations bénéficiaires en portefeuille',
				detail: `${duplicateReason}.`,
				actionCorrective:
					"Fusionner ou radier la fiche adhérent en doublon et contrôler l'absence de double appel de cotisation."
			});
		}
	}

	// --- 4. COHÉRENCE RH ↔ MUTUELLE & OUVRANTS / AYANTS DROIT ---
	for (let idx = 0; idx < mutuelleAdherents.length; idx++) {
		const adh = mutuelleAdherents[idx];
		if (!adh) continue;
		const rowKey = `ADH_ROW:${idx}:${adh.id_adherent}`;
		const rh = rhByMatricule.get(adh.matricule);

		if (adh.matricule.trim() && !rh) {
			failedCoherence.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COH_05',
				dimension: 'Cohérence',
				gravite: 'Majeure',
				source: 'RH ↔ Mutuelle',
				identifiantCible: adh.id_adherent,
				regleViolee: 'Matricule adhérent présent dans le référentiel RH',
				detail: `L'adhérent ${adh.id_adherent} référence un matricule inconnu du SIRH (${adh.matricule}).`,
				actionCorrective:
					"Vérifier le matricule avec la paie ou radier l'affiliation non rattachée aux effectifs."
			});
		} else if (
			rh &&
			adh.type_beneficiaire === 'OuvrantDroit' &&
			rh.statut_rh === 'Sorti' &&
			adh.statut_mutuelle === 'Actif'
		) {
			// NB : Les collaborateurs "Retraité" peuvent légitimement rester "Actif" (maintien Loi Evin)
			failedCoherence.add(rowKey);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COH_01',
				dimension: 'Cohérence',
				gravite: 'Critique',
				source: 'RH ↔ Mutuelle',
				identifiantCible: adh.id_adherent,
				regleViolee: "Radiation mutuelle obligatoire au départ d'un salarié sorti (hors portabilité)",
				detail: `Le salarié ${adh.matricule} est sorti des effectifs RH (le ${rh.date_sortie || 'N/A'}) mais son contrat mutuelle ${adh.id_adherent} est toujours Actif.`,
				actionCorrective:
					'Radier rétroactivement le contrat à la date de sortie RH et suspendre les droits NOEMIE / Tiers Payant.'
			});
		}

		if (adh.type_beneficiaire === 'AyantDroit' && adh.id_ouvrant_droit.trim()) {
			const ouvrant = ouvrantById.get(adh.id_ouvrant_droit);
			if (!ouvrant) {
				failedCoherence.add(rowKey);
				anomalies.push({
					id: nextId(),
					codeRegle: 'DQ_COH_02',
					dimension: 'Cohérence',
					gravite: 'Majeure',
					source: 'Mutuelle',
					identifiantCible: adh.id_adherent,
					regleViolee: 'Ayant droit rattaché à un ouvrant droit existant',
					detail: `L'ayant droit ${adh.id_adherent} pointe vers un ouvrant droit introuvable (${adh.id_ouvrant_droit}).`,
					actionCorrective:
						"Identifier l'ouvrant droit valide via le matricule RH ou procéder à la radiation de l'ayant droit orphelin."
				});
			} else if (adh.statut_mutuelle === 'Actif' && ouvrant.statut_mutuelle !== 'Actif') {
				failedCoherence.add(rowKey);
				anomalies.push({
					id: nextId(),
					codeRegle: 'DQ_COH_03',
					dimension: 'Cohérence',
					gravite: 'Majeure',
					source: 'Mutuelle',
					identifiantCible: adh.id_adherent,
					regleViolee: "Cohérence de statut entre l'ayant droit et son ouvrant droit",
					detail: `L'ayant droit ${adh.id_adherent} est Actif alors que son ouvrant droit ${ouvrant.id_adherent} a le statut "${ouvrant.statut_mutuelle}".`,
					actionCorrective:
						"Aligner immédiatement le statut de l'ayant droit sur la radiation de l'ouvrant droit."
				});
			}
		}
	}

	// --- 5. CONTRÔLES PRESTATIONS SANTÉ ---
	const seenPrestationIds = new Set<string>();
	const seenPrestationSignatures = new Map<string, string>();

	for (let idx = 0; idx < prestationsSante.length; idx++) {
		const prest = prestationsSante[idx];
		if (!prest) continue;
		const prestKey = `PREST_ROW:${idx}:${prest.id_prestation}`;

		// Unicité prestation
		const signature = `${prest.id_adherent}|${prest.date_soins}|${prest.acte}|${prest.frais_reel.toFixed(2)}`;
		let dupPrestDetail: string | null = null;

		if (seenPrestationIds.has(prest.id_prestation)) {
			dupPrestDetail = `Identifiant de prestation ${prest.id_prestation} en doublon`;
		} else if (seenPrestationSignatures.has(signature)) {
			const originalId = seenPrestationSignatures.get(signature);
			dupPrestDetail = `Même soin (${prest.acte} du ${prest.date_soins} à ${prest.frais_reel.toFixed(2)} € pour ${prest.id_adherent}) déjà remboursé sous ${originalId}`;
		}

		seenPrestationIds.add(prest.id_prestation);
		if (!seenPrestationSignatures.has(signature)) {
			seenPrestationSignatures.set(signature, prest.id_prestation);
		}

		if (dupPrestDetail !== null) {
			failedUnicite.add(prestKey);
			const indu = Math.max(0, round2(prest.remboursement_mutuelle));
			montantInduEstime = round2(montantInduEstime + indu);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_UNIC_02',
				dimension: 'Unicité',
				gravite: 'Critique',
				source: 'Prestations',
				identifiantCible: prest.id_prestation,
				regleViolee: 'Non-duplication des décomptes de remboursement santé',
				detail: `${dupPrestDetail}.`,
				actionCorrective:
					'Émettre un dossier de recouvrement (indu) pour double règlement et vérifier le filtre anti-doublon NOEMIE.',
				impactFinancierEstime: indu
			});
		}

		// Validité financière : principe indemnitaire (Sécu + Mutuelle <= Frais réels)
		const totalRembourse = round2(prest.remboursement_secu + prest.remboursement_mutuelle);
		if (
			Number.isNaN(prest.frais_reel) ||
			prest.frais_reel <= 0 ||
			prest.remboursement_secu < 0 ||
			prest.remboursement_mutuelle < 0 ||
			totalRembourse > prest.frais_reel + 0.005
		) {
			failedValidite.add(prestKey);
			const depassement = Math.max(0, round2(totalRembourse - prest.frais_reel));
			montantInduEstime = round2(montantInduEstime + depassement);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_VAL_02',
				dimension: 'Validité',
				gravite: 'Critique',
				source: 'Prestations',
				identifiantCible: prest.id_prestation,
				regleViolee:
					'Principe indemnitaire : cumul remboursements (Sécu + Mutuelle) plafonné aux frais réels engagés',
				detail: `Prestation ${prest.id_prestation} : remboursé ${totalRembourse.toFixed(2)} € (Sécu ${prest.remboursement_secu.toFixed(2)} € + Mutuelle ${prest.remboursement_mutuelle.toFixed(2)} €) pour ${prest.frais_reel.toFixed(2)} € de frais réels (+${depassement.toFixed(2)} €).`,
				actionCorrective:
					'Corriger le paramétrage du barème de garantie et récupérer le trop-perçu auprès du bénéficiaire.',
				impactFinancierEstime: depassement
			});
		}

		// Cohérence Mutuelle ↔ Prestations (existence adhérent + antériorité d'adhésion)
		const adh = adherentById.get(prest.id_adherent);
		if (!adh) {
			failedCoherence.add(prestKey);
			const indu = Math.max(0, round2(prest.remboursement_mutuelle));
			montantInduEstime = round2(montantInduEstime + indu);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COH_05',
				dimension: 'Cohérence',
				gravite: 'Majeure',
				source: 'Mutuelle ↔ Prestations',
				identifiantCible: prest.id_prestation,
				regleViolee: 'Prestation rattachée à un adhérent existant en portefeuille',
				detail: `La prestation ${prest.id_prestation} référence un id_adherent inconnu (${prest.id_adherent}).`,
				actionCorrective: "Bloquer le paiement et réconcilier l'identifiant bénéficiaire avec le flux NOEMIE.",
				impactFinancierEstime: indu
			});
		} else if (adh.date_adhesion && prest.date_soins < adh.date_adhesion) {
			failedCoherence.add(prestKey);
			const indu = Math.max(0, round2(prest.remboursement_mutuelle));
			montantInduEstime = round2(montantInduEstime + indu);
			anomalies.push({
				id: nextId(),
				codeRegle: 'DQ_COH_04',
				dimension: 'Cohérence',
				gravite: 'Majeure',
				source: 'Mutuelle ↔ Prestations',
				identifiantCible: prest.id_prestation,
				regleViolee: "Date de soins postérieure ou égale à la date d'effet d'adhésion",
				detail: `Prestation ${prest.id_prestation} : soins réalisés le ${prest.date_soins}, avant l'adhésion de ${adh.id_adherent} (${adh.date_adhesion}).`,
				actionCorrective:
					"Vérifier une éventuelle reprise d'ancienneté ; à défaut, rejeter la prise en charge hors période de couverture.",
				impactFinancierEstime: indu
			});
		}
	}

	const completude = computeDimensionScore(
		rhEffectifs.length + mutuelleAdherents.length,
		failedCompletude
	);
	const unicite = computeDimensionScore(
		mutuelleAdherents.length + prestationsSante.length,
		failedUnicite
	);
	const validite = computeDimensionScore(
		mutuelleAdherents.length + prestationsSante.length,
		failedValidite
	);
	const coherence = computeDimensionScore(
		mutuelleAdherents.length + prestationsSante.length,
		failedCoherence
	);
	const global = round1((completude + unicite + validite + coherence) / 4);

	const parDimension: Record<DimensionQualite, number> = {
		Complétude: 0,
		Unicité: 0,
		Validité: 0,
		Cohérence: 0
	};
	let critiques = 0;
	let majeures = 0;
	let mineures = 0;

	for (const a of anomalies) {
		parDimension[a.dimension] += 1;
		if (a.gravite === 'Critique') critiques += 1;
		else if (a.gravite === 'Majeure') majeures += 1;
		else mineures += 1;
	}

	return {
		scores: {
			global,
			completude,
			unicite,
			validite,
			coherence
		},
		resume: {
			totalAnomalies: anomalies.length,
			critiques,
			majeures,
			mineures,
			parDimension,
			montantInduEstime
		},
		anomalies
	};
}
