<script lang="ts">
	import type { CodeRegleQualite, DataQualityAnomaly, DimensionQualite } from '$lib/engine';
	import type { GraviteAnomalie } from '$lib/engine';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	const report = $derived(cockpit.dataQualityReport);

	let selectedGravite = $state<'ALL' | GraviteAnomalie>('ALL');
	let selectedDimension = $state<'ALL' | DimensionQualite>('ALL');
	let selectedRule = $state<'ALL' | CodeRegleQualite>('ALL');
	let searchQuery = $state('');
	let currentPage = $state(1);
	const PAGE_SIZE = 20;

	let selectedAnomalyId = $state<string | null>(null);

	const RULE_LABELS: Record<CodeRegleQualite, string> = {
		DQ_COH_01: 'DQ_COH_01 — Salarié sorti encore actif mutuelle',
		DQ_COH_02: 'DQ_COH_02 — Ayant droit sans ouvrant droit',
		DQ_COH_03: 'DQ_COH_03 — Ayant droit actif sur ouvrant radié',
		DQ_COH_04: "DQ_COH_04 — Soins antérieurs à l'adhésion",
		DQ_COH_05: 'DQ_COH_05 — Matricule / Adhérent introuvable',
		DQ_VAL_01: 'DQ_VAL_01 — NIR masqué mal formaté',
		DQ_VAL_02: 'DQ_VAL_02 — Remboursement > frais réels',
		DQ_COMP_01: 'DQ_COMP_01 — NIR absent (vide)',
		DQ_COMP_02: 'DQ_COMP_02 — Champs contractuels manquants',
		DQ_COMP_03: 'DQ_COMP_03 — Date sortie RH manquante',
		DQ_COMP_04: 'DQ_COMP_04 — ID ouvrant droit manquant',
		DQ_UNIC_01: "DQ_UNIC_01 — Doublon d'adhérent",
		DQ_UNIC_02: 'DQ_UNIC_02 — Doublon de prestation santé'
	};

	const availableRules = $derived.by(() => {
		const counts = new Map<CodeRegleQualite, number>();
		for (const a of report.anomalies) {
			counts.set(a.codeRegle, (counts.get(a.codeRegle) ?? 0) + 1);
		}
		return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
	});

	const filteredAnomalies = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return report.anomalies.filter((a) => {
			if (selectedGravite !== 'ALL' && a.gravite !== selectedGravite) return false;
			if (selectedDimension !== 'ALL' && a.dimension !== selectedDimension) return false;
			if (selectedRule !== 'ALL' && a.codeRegle !== selectedRule) return false;
			if (q) {
				const haystack =
					`${a.identifiantCible} ${a.codeRegle} ${a.source} ${a.regleViolee} ${cockpit.displayText(a.detail)}`.toLowerCase();
				if (!haystack.includes(q)) return false;
			}
			return true;
		});
	});

	const totalPages = $derived(Math.max(1, Math.ceil(filteredAnomalies.length / PAGE_SIZE)));

	$effect(() => {
		if (currentPage > totalPages) {
			currentPage = 1;
		}
	});

	const paginatedAnomalies = $derived(
		filteredAnomalies.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
	);

	const activeAnomaly = $derived.by<DataQualityAnomaly | null>(() => {
		if (selectedAnomalyId) {
			const match = filteredAnomalies.find((a) => a.id === selectedAnomalyId);
			if (match) return match;
		}
		return filteredAnomalies[0] ?? null;
	});

	// Résolution croisée des enregistrements liés à l'anomalie sélectionnée
	const inspectionContext = $derived.by(() => {
		const anomaly = activeAnomaly;
		if (!anomaly) return null;

		const target = anomaly.identifiantCible;
		const prestation = target.startsWith('PREST')
			? (cockpit.prestationById.get(target) ?? null)
			: null;

		const adherentId = prestation
			? prestation.id_adherent
			: target.startsWith('ADH')
				? target
				: null;

		const adherent = adherentId ? (cockpit.adherentById.get(adherentId) ?? null) : null;

		const matricule = adherent
			? adherent.matricule
			: target.startsWith('EMP')
				? target
				: null;

		const rh = matricule ? (cockpit.rhByMatricule.get(matricule) ?? null) : null;

		const ouvrantParent =
			adherent && adherent.type_beneficiaire === 'AyantDroit' && adherent.id_ouvrant_droit
				? (cockpit.adherentById.get(adherent.id_ouvrant_droit) ?? null)
				: null;

		return {
			anomaly,
			rh,
			adherent,
			ouvrantParent,
			prestation
		};
	});

	const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

	function severityBadgeClass(gravite: GraviteAnomalie): string {
		if (gravite === 'Critique') {
			return 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300';
		}
		if (gravite === 'Majeure') {
			return 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300';
		}
		return 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300';
	}

	function resetFilters(): void {
		selectedGravite = 'ALL';
		selectedDimension = 'ALL';
		selectedRule = 'ALL';
		searchQuery = '';
		currentPage = 1;
	}
</script>

<div class="space-y-5">
	<!-- Bandeau Bento des sous-scores DAMA -->
	<section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-emerald-600 uppercase dark:text-emerald-400">Global</p>
			<p class="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
				{report.scores.global}<span class="text-xs font-normal text-slate-400">/100</span>
			</p>
			<p class="text-[11px] text-slate-500">{report.resume.totalAnomalies} anomalies</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">Complétude</p>
			<p class="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{report.scores.completude}%</p>
			<p class="text-[11px] text-slate-500">{report.resume.parDimension['Complétude']} écarts</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">Unicité</p>
			<p class="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{report.scores.unicite}%</p>
			<p class="text-[11px] text-slate-500">{report.resume.parDimension['Unicité']} écarts</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">Validité</p>
			<p class="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{report.scores.validite}%</p>
			<p class="text-[11px] text-slate-500">{report.resume.parDimension['Validité']} écarts</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">Cohérence</p>
			<p class="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{report.scores.coherence}%</p>
			<p class="text-[11px] text-slate-500">{report.resume.parDimension['Cohérence']} écarts</p>
		</div>
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-rose-600 uppercase dark:text-rose-400">Indu estimé</p>
			<p class="mt-1 text-xl font-extrabold text-rose-600 dark:text-rose-400">
				{eur.format(report.resume.montantInduEstime)}
			</p>
			<p class="text-[11px] text-slate-500">Sur-remb. & doublons</p>
		</div>
	</section>

	<!-- Barre de filtres et recherche -->
	<section
		class="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="grid grid-cols-1 gap-3 md:grid-cols-12">
			<!-- Filtre Gravité -->
			<div class="flex flex-wrap items-center gap-1.5 md:col-span-4">
				{#each [
					{ id: 'ALL' as const, label: `Toutes (${report.resume.totalAnomalies})` },
					{ id: 'Critique' as const, label: `Critiques (${report.resume.critiques})` },
					{ id: 'Majeure' as const, label: `Majeures (${report.resume.majeures})` },
					{ id: 'Mineure' as const, label: `Mineures (${report.resume.mineures})` }
				] as g (g.id)}
					<button
						type="button"
						onclick={() => {
							selectedGravite = g.id;
							currentPage = 1;
						}}
						class="rounded-lg px-2.5 py-1.5 text-xs font-semibold transition {selectedGravite ===
						g.id
							? 'bg-emerald-600 text-white'
							: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}"
					>
						{g.label}
					</button>
				{/each}
			</div>

			<!-- Filtre Dimension -->
			<div class="md:col-span-2">
				<label class="sr-only" for="filter-dimension">Filtrer par dimension DAMA</label>
				<select
					id="filter-dimension"
					bind:value={selectedDimension}
					onchange={() => (currentPage = 1)}
					class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
				>
					<option value="ALL">Toutes dimensions</option>
					<option value="Complétude">Complétude</option>
					<option value="Unicité">Unicité</option>
					<option value="Validité">Validité</option>
					<option value="Cohérence">Cohérence</option>
				</select>
			</div>

			<!-- Filtre Type de Règle -->
			<div class="md:col-span-3">
				<label class="sr-only" for="filter-rule">Filtrer par règle métier</label>
				<select
					id="filter-rule"
					bind:value={selectedRule}
					onchange={() => (currentPage = 1)}
					class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
				>
					<option value="ALL">Tous types de règles</option>
					{#each availableRules as [code, count] (code)}
						<option value={code}>{RULE_LABELS[code]} ({count})</option>
					{/each}
				</select>
			</div>

			<!-- Recherche texte -->
			<div class="flex gap-2 md:col-span-3">
				<input
					type="search"
					bind:value={searchQuery}
					oninput={() => (currentPage = 1)}
					placeholder="Rechercher ID, matricule, acte…"
					class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
				/>
				{#if selectedGravite !== 'ALL' || selectedDimension !== 'ALL' || selectedRule !== 'ALL' || searchQuery}
					<button
						type="button"
						onclick={resetFilters}
						class="shrink-0 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
						title="Réinitialiser les filtres"
					>
						Reset
					</button>
				{/if}
			</div>
		</div>
	</section>

	<!-- Grille Maître-Détail : Liste des anomalies (7 col) + Fiche d'inspection croisée RH vs Mutuelle (5 col) -->
	<section class="grid grid-cols-1 gap-4 xl:grid-cols-12">
		<!-- Tableau des anomalies -->
		<div
			class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs xl:col-span-7 dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
				<h2 class="text-sm font-bold text-slate-900 dark:text-white">
					Anomalies détectées ({filteredAnomalies.length})
				</h2>
				<span class="text-xs text-slate-500 dark:text-slate-400">
					Cliquez sur une ligne pour inspecter l'écart inter-fichiers
				</span>
			</div>

			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs">
					<thead
						class="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400"
					>
						<tr>
							<th class="px-3.5 py-2.5">Gravité</th>
							<th class="px-3.5 py-2.5">Règle & Dimension</th>
							<th class="px-3.5 py-2.5">Cible</th>
							<th class="px-3.5 py-2.5">Périmètre</th>
							<th class="px-3.5 py-2.5">Synthèse de l'écart</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-200/70 dark:divide-slate-800/80">
						{#each paginatedAnomalies as item (item.id)}
							<tr
								onclick={() => (selectedAnomalyId = item.id)}
								class="cursor-pointer transition {activeAnomaly?.id === item.id
									? 'bg-emerald-500/10 dark:bg-emerald-500/15'
									: 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}"
							>
								<td class="px-3.5 py-3 whitespace-nowrap">
									<span
										class="inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold {severityBadgeClass(
											item.gravite
										)}"
									>
										{item.gravite}
									</span>
								</td>
								<td class="px-3.5 py-3 whitespace-nowrap">
									<p class="font-mono font-bold text-slate-900 dark:text-white">{item.codeRegle}</p>
									<p class="text-[11px] text-slate-500">{item.dimension}</p>
								</td>
								<td class="px-3.5 py-3 font-mono font-semibold whitespace-nowrap text-emerald-700 dark:text-emerald-400">
									{item.identifiantCible}
								</td>
								<td class="px-3.5 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
									{item.source}
								</td>
								<td class="max-w-xs truncate px-3.5 py-3 text-slate-600 dark:text-slate-300">
									{cockpit.displayText(item.detail)}
								</td>
							</tr>
						{:else}
							<tr>
								<td colspan="5" class="px-4 py-10 text-center text-xs text-slate-500">
									Aucune anomalie ne correspond aux filtres sélectionnés.
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<!-- Pagination -->
			{#if totalPages > 1}
				<div
					class="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800"
				>
					<span class="text-slate-500 dark:text-slate-400">
						Page <strong>{currentPage}</strong> sur <strong>{totalPages}</strong>
					</span>
					<div class="flex gap-1.5">
						<button
							type="button"
							disabled={currentPage <= 1}
							onclick={() => (currentPage -= 1)}
							class="rounded-lg border border-slate-200 px-3 py-1 font-medium disabled:opacity-40 dark:border-slate-700"
						>
							Précédent
						</button>
						<button
							type="button"
							disabled={currentPage >= totalPages}
							onclick={() => (currentPage += 1)}
							class="rounded-lg border border-slate-200 px-3 py-1 font-medium disabled:opacity-40 dark:border-slate-700"
						>
							Suivant
						</button>
					</div>
				</div>
			{/if}
		</div>

		<!-- Panneau d'inspection croisée RH vs Mutuelle vs Prestations -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-5 dark:border-slate-800 dark:bg-slate-900"
		>
			{#if inspectionContext}
				<div class="flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
					<div>
						<span class="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
							{inspectionContext.anomaly.id} • {inspectionContext.anomaly.codeRegle}
						</span>
						<h3 class="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
							{inspectionContext.anomaly.regleViolee}
						</h3>
					</div>
					<span
						class="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold {severityBadgeClass(
							inspectionContext.anomaly.gravite
						)}"
					>
						{inspectionContext.anomaly.gravite}
					</span>
				</div>

				<div class="mt-3 space-y-3 text-xs">
					<div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
						<p class="font-semibold text-slate-700 dark:text-slate-200">Constat détaillé</p>
						<p class="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
							{cockpit.displayText(inspectionContext.anomaly.detail)}
						</p>
						{#if inspectionContext.anomaly.impactFinancierEstime !== undefined && inspectionContext.anomaly.impactFinancierEstime > 0}
							<p class="mt-2 font-semibold text-rose-600 dark:text-rose-400">
								Enjeu financier estimé : {eur.format(inspectionContext.anomaly.impactFinancierEstime)}
							</p>
						{/if}
					</div>

					<div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
						<p class="font-semibold text-emerald-800 dark:text-emerald-300">
							Action corrective recommandée
						</p>
						<p class="mt-1 leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
							{inspectionContext.anomaly.actionCorrective}
						</p>
					</div>

					<!-- Comparaison croisée RH vs Mutuelle -->
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<!-- Fiche SIRH -->
						<div class="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
							<p class="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
								Référentiel SIRH
							</p>
							{#if inspectionContext.rh}
								<dl class="mt-2 space-y-1">
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Matricule</dt>
										<dd class="font-mono font-semibold">{inspectionContext.rh.matricule}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Collaborateur</dt>
										<dd class="font-semibold">{cockpit.displayPerson(inspectionContext.rh.prenom, inspectionContext.rh.nom)}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Statut RH</dt>
										<dd
											class="font-bold {inspectionContext.rh.statut_rh === 'Sorti'
												? 'text-rose-600 dark:text-rose-400'
												: 'text-emerald-600 dark:text-emerald-400'}"
										>
											{inspectionContext.rh.statut_rh}
										</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Entrée</dt>
										<dd class="font-mono">{inspectionContext.rh.date_entree}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Sortie</dt>
										<dd class="font-mono">{inspectionContext.rh.date_sortie || '—'}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Entité</dt>
										<dd class="truncate">{inspectionContext.rh.entite}</dd>
									</div>
								</dl>
							{:else}
								<p class="mt-2 text-slate-400 italic">Aucun salarié rattaché dans rh_effectifs.csv.</p>
							{/if}
						</div>

						<!-- Fiche Mutuelle -->
						<div class="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
							<p class="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
								Fiche Mutuelle
							</p>
							{#if inspectionContext.adherent}
								<dl class="mt-2 space-y-1">
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">ID Adhérent</dt>
										<dd class="font-mono font-semibold">{inspectionContext.adherent.id_adherent}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Type</dt>
										<dd class="font-semibold">{inspectionContext.adherent.type_beneficiaire}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Statut Mutuelle</dt>
										<dd
											class="font-bold {inspectionContext.adherent.statut_mutuelle === 'Actif'
												? 'text-emerald-600 dark:text-emerald-400'
												: 'text-slate-500'}"
										>
											{inspectionContext.adherent.statut_mutuelle}
										</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Adhésion</dt>
										<dd class="font-mono">{inspectionContext.adherent.date_adhesion}</dd>
									</div>
									<div class="flex justify-between gap-2">
										<dt class="text-slate-500">Formule</dt>
										<dd>{inspectionContext.adherent.formule}</dd>
									</div>
									<div class="pt-1">
										<dt class="text-slate-500">NIR masqué</dt>
										<dd class="mt-0.5 font-mono text-[11px] font-semibold">
											{cockpit.displayNir(inspectionContext.adherent.nir_masque)}
										</dd>
									</div>
								</dl>
								{#if inspectionContext.adherent.type_beneficiaire === 'AyantDroit'}
									<div class="mt-2 border-t border-slate-200 pt-2 dark:border-slate-800">
										<p class="text-[11px] text-slate-500">
											Ouvrant droit cible :
											<span class="font-mono font-semibold">
												{inspectionContext.adherent.id_ouvrant_droit || 'Manquant'}
											</span>
											{#if inspectionContext.ouvrantParent}
												({inspectionContext.ouvrantParent.statut_mutuelle})
											{:else}
												<span class="font-semibold text-rose-600 dark:text-rose-400">
													(Introuvable)
												</span>
											{/if}
										</p>
									</div>
								{/if}
							{:else}
								<p class="mt-2 text-slate-400 italic">Aucune fiche dans mutuelle_adherents.csv.</p>
							{/if}
						</div>
					</div>

					<!-- Fiche Prestation si applicable -->
					{#if inspectionContext.prestation}
						<div class="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
							<p class="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
								Décompte Prestation Santé ({inspectionContext.prestation.id_prestation})
							</p>
							<div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
								<div>
									<p class="text-[11px] text-slate-500">Date soins</p>
									<p class="font-mono font-semibold">{inspectionContext.prestation.date_soins}</p>
								</div>
								<div>
									<p class="text-[11px] text-slate-500">Frais réels</p>
									<p class="font-mono font-semibold">{eur.format(inspectionContext.prestation.frais_reel)}</p>
								</div>
								<div>
									<p class="text-[11px] text-slate-500">Remb. Sécu</p>
									<p class="font-mono font-semibold">{eur.format(inspectionContext.prestation.remboursement_secu)}</p>
								</div>
								<div>
									<p class="text-[11px] text-slate-500">Remb. Mutuelle</p>
									<p class="font-mono font-bold text-emerald-600 dark:text-emerald-400">
										{eur.format(inspectionContext.prestation.remboursement_mutuelle)}
									</p>
								</div>
							</div>
							<p class="mt-2 text-[11px] text-slate-500">
								Acte : <strong class="text-slate-800 dark:text-slate-200">{inspectionContext.prestation.acte}</strong>
								• Cumul remboursé :
								<strong
									class={inspectionContext.prestation.remboursement_secu + inspectionContext.prestation.remboursement_mutuelle >
									inspectionContext.prestation.frais_reel + 0.005
										? 'text-rose-600 dark:text-rose-400'
										: 'text-slate-800 dark:text-slate-200'}
								>
									{eur.format(inspectionContext.prestation.remboursement_secu + inspectionContext.prestation.remboursement_mutuelle)}
								</strong>
							</p>
						</div>
					{/if}
				</div>
			{:else}
				<p class="py-12 text-center text-xs text-slate-500">
					Sélectionnez une anomalie dans la liste pour afficher le rapprochement détaillé RH vs
					Mutuelle.
				</p>
			{/if}
		</div>
	</section>
</div>
