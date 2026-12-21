import type {
	HabilitationRow,
	IncidentDoraRow,
	MutuelleAdherentRow,
	OuiNon,
	PrestationSanteRow,
	RhEffectifRow,
	StatutAcces,
	StatutMutuelle,
	StatutRh,
	TypeBeneficiaire
} from './types';

/**
 * Parse un contenu CSV conforme RFC 4180 (gestion des guillemets et fins de lignes CRLF/LF)
 * en tableau d'objets indexés par l'en-tête.
 */
export function parseCsvRecords(csvText: string): Record<string, string>[] {
	const cleaned = csvText.replace(/^\uFEFF/, '').trim();
	if (!cleaned) return [];

	const lines = splitCsvLines(cleaned);
	const headerLine = lines[0];
	if (!headerLine) return [];

	const headers = parseCsvRow(headerLine).map((h) => h.trim());
	const records: Record<string, string>[] = [];

	for (let i = 1; i < lines.length; i++) {
		const line = lines[i];
		if (!line || line.trim() === '') continue;
		const values = parseCsvRow(line);
		const record: Record<string, string> = {};
		for (let col = 0; col < headers.length; col++) {
			const key = headers[col];
			if (key !== undefined) {
				record[key] = (values[col] ?? '').trim();
			}
		}
		records.push(record);
	}

	return records;
}

function splitCsvLines(text: string): string[] {
	const lines: string[] = [];
	let current = '';
	let inQuotes = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (ch === '"') {
			inQuotes = !inQuotes;
			current += ch;
		} else if ((ch === '\n' || ch === '\r') && !inQuotes) {
			if (ch === '\r' && text[i + 1] === '\n') {
				i++;
			}
			lines.push(current);
			current = '';
		} else {
			current += ch;
		}
	}
	if (current.length > 0) {
		lines.push(current);
	}
	return lines;
}

function parseCsvRow(line: string): string[] {
	const cells: string[] = [];
	let current = '';
	let inQuotes = false;

	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (ch === '"') {
			if (inQuotes && line[i + 1] === '"') {
				current += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === ',' && !inQuotes) {
			cells.push(current);
			current = '';
		} else {
			current += ch;
		}
	}
	cells.push(current);
	return cells;
}

export function parseRhEffectifsCsv(csvText: string): RhEffectifRow[] {
	return parseCsvRecords(csvText).map((r) => ({
		matricule: r['matricule'] ?? '',
		nom: r['nom'] ?? '',
		prenom: r['prenom'] ?? '',
		statut_rh: (r['statut_rh'] ?? 'Actif') as StatutRh,
		date_entree: r['date_entree'] ?? '',
		date_sortie: r['date_sortie'] ?? '',
		entite: r['entite'] ?? ''
	}));
}

export function parseMutuelleAdherentsCsv(csvText: string): MutuelleAdherentRow[] {
	return parseCsvRecords(csvText).map((r) => ({
		id_adherent: r['id_adherent'] ?? '',
		matricule: r['matricule'] ?? '',
		nir_masque: r['nir_masque'] ?? '',
		type_beneficiaire: (r['type_beneficiaire'] ?? 'OuvrantDroit') as TypeBeneficiaire,
		id_ouvrant_droit: r['id_ouvrant_droit'] ?? '',
		statut_mutuelle: (r['statut_mutuelle'] ?? 'Actif') as StatutMutuelle,
		date_adhesion: r['date_adhesion'] ?? '',
		formule: r['formule'] ?? ''
	}));
}

export function parsePrestationsSanteCsv(csvText: string): PrestationSanteRow[] {
	return parseCsvRecords(csvText).map((r) => ({
		id_prestation: r['id_prestation'] ?? '',
		id_adherent: r['id_adherent'] ?? '',
		date_soins: r['date_soins'] ?? '',
		acte: r['acte'] ?? '',
		frais_reel: Number.parseFloat(r['frais_reel'] ?? '0'),
		remboursement_secu: Number.parseFloat(r['remboursement_secu'] ?? '0'),
		remboursement_mutuelle: Number.parseFloat(r['remboursement_mutuelle'] ?? '0')
	}));
}

export function parseHabilitationsCsv(csvText: string): HabilitationRow[] {
	return parseCsvRecords(csvText).map((r) => ({
		matricule: r['matricule'] ?? '',
		outil: r['outil'] ?? '',
		role: r['role'] ?? '',
		acces_donnees_sante: (r['acces_donnees_sante'] ?? 'Non') as OuiNon,
		date_attribution: r['date_attribution'] ?? '',
		derniere_revue: r['derniere_revue'] ?? '',
		statut_acces: (r['statut_acces'] ?? 'Actif') as StatutAcces
	}));
}

export function parseIncidentsDoraCsv(csvText: string): IncidentDoraRow[] {
	return parseCsvRecords(csvText).map((r) => ({
		id_incident: r['id_incident'] ?? '',
		date_debut: r['date_debut'] ?? '',
		duree_minutes: Number.parseInt(r['duree_minutes'] ?? '0', 10),
		service_impacte: r['service_impacte'] ?? '',
		prestataire_tic: r['prestataire_tic'] ?? '',
		adherents_impactes: Number.parseInt(r['adherents_impactes'] ?? '0', 10),
		perte_donnees: (r['perte_donnees'] ?? 'Non') as OuiNon,
		statut: r['statut'] ?? ''
	}));
}
