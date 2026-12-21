import { describe, expect, it } from 'vitest';
import { buildPrivacyNamePairs, formatNir, formatPersonName, scrubFreeText } from './privacy';
import type { RhEffectifRow } from '$lib/engine';

describe('privacy — Mode Discrétion / Anonymisation RGPD', () => {
	const rhSample: RhEffectifRow[] = [
		{
			matricule: 'EMP0001',
			nom: 'PETIT',
			prenom: 'Clara',
			statut_rh: 'Actif',
			date_entree: '2020-01-01',
			date_sortie: '',
			entite: 'IT & Digital'
		}
	];

	it('masque ou affiche les noms et NIR selon le flag privacyMode', () => {
		expect(formatPersonName('Clara', 'PETIT', false)).toBe('Clara PETIT');
		expect(formatPersonName('Clara', 'PETIT', true)).toBe('C•••• P••••');

		expect(formatNir('1 85 04 75 *** *** 42', false)).toBe('1 85 04 75 *** *** 42');
		expect(formatNir('1 85 04 75 *** *** 42', true)).toBe('• •• •• •• ••• ••• ••');
		expect(formatNir('', true)).toBe('— (NIR absent)');
	});

	it('anonymise également les identités et NIR cités dans les descriptions textuelles', () => {
		const pairs = buildPrivacyNamePairs(rhSample);
		const raw =
			'Le collaborateur Clara PETIT (EMP0001) a un NIR "9 85 19 75 *** *** 42" invalide.';
		const scrubbed = scrubFreeText(raw, true, pairs);

		expect(scrubbed).not.toContain('Clara PETIT');
		expect(scrubbed).not.toContain('9 85 19 75');
		expect(scrubbed).toContain('C•••• P••••');
		expect(scrubbed).toContain('• •• •• •• ••• ••• ••');
	});
});
