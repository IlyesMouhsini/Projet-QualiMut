import type { RhEffectifRow } from '$lib/engine';

const MASKED_NIR_PLACEHOLDER = '• •• •• •• ••• ••• ••';

/**
 * Masque un mot nominatif (nom ou prénom) en conservant uniquement l'initiale.
 * Ex: "MARTIN" -> "M••••", "Clara" -> "C••••"
 */
export function maskWord(word: string, enabled: boolean): string {
	const trimmed = word.trim();
	if (!trimmed) return '';
	if (!enabled) return trimmed;
	return `${trimmed[0]}••••`;
}

/**
 * Formate un couple Prénom NOM en respectant le Mode Discrétion RGPD.
 */
export function formatPersonName(prenom: string, nom: string, privacyMode: boolean): string {
	const p = prenom.trim();
	const n = nom.trim();
	if (!p && !n) return 'Identité non renseignée';
	if (!privacyMode) return `${p} ${n}`.trim();
	const mp = p ? `${p[0]}••••` : '';
	const mn = n ? `${n[0]}••••` : '';
	return `${mp} ${mn}`.trim();
}

/**
 * Masque intégralement un NIR (valide ou mal formaté) lorsque le Mode Discrétion RGPD est actif.
 */
export function formatNir(nir: string, privacyMode: boolean): string {
	const trimmed = nir.trim();
	if (!trimmed) return '— (NIR absent)';
	if (!privacyMode) return trimmed;
	return MASKED_NIR_PLACEHOLDER;
}

/**
 * Construit un dictionnaire de remplacement "Prénom NOM" -> "P•••• N••••"
 * à partir du référentiel RH chargé.
 */
export function buildPrivacyNamePairs(rhRows: RhEffectifRow[]): Array<[string, string]> {
	const seen = new Set<string>();
	const pairs: Array<[string, string]> = [];

	for (const rh of rhRows) {
		const full = `${rh.prenom.trim()} ${rh.nom.trim()}`.trim();
		if (full.length > 2 && !seen.has(full)) {
			seen.add(full);
			pairs.push([full, formatPersonName(rh.prenom, rh.nom, true)]);
		}
	}
	return pairs;
}

/**
 * Anonymise à la volée les NIR et les noms/prénoms présents dans les libellés
 * descriptifs d'anomalies lorsque le Mode Discrétion RGPD est activé.
 */
export function scrubFreeText(
	text: string,
	privacyMode: boolean,
	namePairs: Array<[string, string]> = []
): string {
	if (!privacyMode || !text) return text;

	// 1. Masque toute valeur citée après 'NIR "' (y compris NIR mal formatés ou tronqués)
	let out = text.replace(/NIR "[^"]*"/g, `NIR "${MASKED_NIR_PLACEHOLDER}"`);

	// 2. Masque tout motif de type NIR masqué résiduel en texte libre
	out = out.replace(
		/\b[1-9] \d{2} [0-9A-Z]{2} [0-9A-Z]{2} \*\*\*(?: \*\*\*(?: [0-9A-Z]{2})?)?/g,
		MASKED_NIR_PLACEHOLDER
	);

	// 3. Remplace les identités complètes connues du référentiel RH
	for (const [full, masked] of namePairs) {
		if (out.includes(full)) {
			out = out.replaceAll(full, masked);
		}
	}

	return out;
}
