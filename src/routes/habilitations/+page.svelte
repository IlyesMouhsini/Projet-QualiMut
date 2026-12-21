<script lang="ts">
	import {
		DEFAULT_AUTHORIZED_HEALTH_ROLES,
		DEFAULT_MAX_REVIEW_AGE_DAYS,
		DEFAULT_REFERENCE_DATE,
		daysBetweenIsoDates,
		type CodeRegleAcces,
		type HabilitationRow,
		type StatutRh
	} from '$lib/engine';
	import {
		cockpit,
		makeHabilitationKey,
		type IamReviewDecision
	} from '$lib/stores/cockpit.svelte';

	const baseline = $derived(cockpit.baselineAccessReport);
	const current = $derived(cockpit.accessReport);

	let filterMode = $state<
		'ALL_ISSUES' | 'ORPHANS' | 'HEALTH_EXCESS' | 'OVERDUE_REVIEW' | 'DUPLICATES' | 'TREATED'
	>('ALL_ISSUES');
	let selectedTool = $state<string>('ALL');
	let onlyHealthData = $state<boolean>(false);
	let searchQuery = $state<string>('');
	let currentPage = $state(1);
	const PAGE_SIZE = 20;

	interface EnrichedAccountRow {
		key: string;
		index: number;
		original: HabilitationRow;
		statutRh: StatutRh | 'Inconnu';
		dateSortieRh: string;
		joursDepuisRevue: number | null;
		initialIssues: CodeRegleAcces[];
		decision: IamReviewDecision | null;
		isResolved: boolean;
	}

	const authorizedHealthSet = new Set<string>(DEFAULT_AUTHORIZED_HEALTH_ROLES);

	// Construction des lignes enrichies pour la campagne interactive de revue des droits
	const reviewRows = $derived.by<EnrichedAccountRow[]>(() => {
		const seenActiveTuples = new Set<string>();
		const rows: EnrichedAccountRow[] = [];

		for (let idx = 0; idx < cockpit.habilitations.length; idx++) {
			const hab = cockpit.habilitations[idx];
			if (!hab || hab.statut_acces !== 'Actif') continue;

			const key = makeHabilitationKey(idx, hab);
			const rh = cockpit.rhByMatricule.get(hab.matricule);
			const statutRh: StatutRh | 'Inconnu' = rh ? rh.statut_rh : 'Inconnu';
			const joursDepuisRevue = hab.derniere_revue.trim()
				? daysBetweenIsoDates(hab.derniere_revue, DEFAULT_REFERENCE_DATE)
				: null;

			const initialIssues: CodeRegleAcces[] = [];
			if (!rh) {
				initialIssues.push('HAB_ORPH_INCONNU');
			} else if (rh.statut_rh === 'Sorti' || rh.statut_rh === 'Retraité') {
				initialIssues.push('HAB_ORPH_SORTI');
			}
			if (hab.acces_donnees_sante === 'Oui' && !authorizedHealthSet.has(hab.role)) {
				initialIssues.push('HAB_SANTE_EXCESSIF');
			}
			if (joursDepuisRevue === null || joursDepuisRevue > DEFAULT_MAX_REVIEW_AGE_DAYS) {
				initialIssues.push('HAB_REVUE_ECHUE');
			}

			const tupleKey = `${hab.matricule}|${hab.outil}|${hab.role}`;
			if (seenActiveTuples.has(tupleKey)) {
				initialIssues.push('HAB_DOUBLON');
			} else {
				seenActiveTuples.add(tupleKey);
			}

			if (initialIssues.length === 0) continue;

			const decision = cockpit.iamDecisions[key] ?? null;
			const isOrphan =
				initialIssues.includes('HAB_ORPH_SORTI') || initialIssues.includes('HAB_ORPH_INCONNU');
			const isExcessHealth = initialIssues.includes('HAB_SANTE_EXCESSIF');
			const isDup = initialIssues.includes('HAB_DOUBLON');

			let isResolved = false;
			if (decision === 'revoke') {
				isResolved = true;
			} else if (decision === 'restrict_health') {
				isResolved = !isOrphan && !isDup;
			} else if (decision === 'approve') {
				isResolved = !isOrphan && !isExcessHealth && !isDup;
			}

			rows.push({
				key,
				index: idx,
				original: hab,
				statutRh,
				dateSortieRh: rh?.date_sortie ?? '',
				joursDepuisRevue,
				initialIssues,
				decision,
				isResolved
			});
		}

		return rows;
	});

	const availableTools = $derived(
		Array.from(new Set(reviewRows.map((r) => r.original.outil))).sort()
	);

	const filteredRows = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return reviewRows.filter((row) => {
			if (filterMode === 'ORPHANS') {
				if (
					!row.initialIssues.includes('HAB_ORPH_SORTI') &&
					!row.initialIssues.includes('HAB_ORPH_INCONNU')
				)
					return false;
			} else if (filterMode === 'HEALTH_EXCESS') {
				if (!row.initialIssues.includes('HAB_SANTE_EXCESSIF')) return false;
			} else if (filterMode === 'OVERDUE_REVIEW') {
				if (!row.initialIssues.includes('HAB_REVUE_ECHUE')) return false;
			} else if (filterMode === 'DUPLICATES') {
				if (!row.initialIssues.includes('HAB_DOUBLON')) return false;
			} else if (filterMode === 'TREATED') {
				if (!row.decision) return false;
			}

			if (selectedTool !== 'ALL' && row.original.outil !== selectedTool) return false;
			if (onlyHealthData && row.original.acces_donnees_sante !== 'Oui') return false;

			if (q) {
				const person = cockpit.displayPersonByMatricule(row.original.matricule).toLowerCase();
				const hay =
					`${row.original.matricule} ${person} ${row.original.outil} ${row.original.role}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
	});

	const totalPages = $derived(Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE)));

	$effect(() => {
		if (currentPage > totalPages) currentPage = 1;
	});

	const paginatedRows = $derived(
		filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
	);

	const ISSUE_BADGES: Record<CodeRegleAcces, { label: string; cls: string }> = {
		HAB_ORPH_SORTI: {
			label: 'Orphelin (Salarié sorti)',
			cls: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300'
		},
		HAB_ORPH_INCONNU: {
			label: 'Orphelin (Hors SIRH)',
			cls: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300'
		},
		HAB_SANTE_EXCESSIF: {
			label: 'Accès Santé Excessif',
			cls: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300'
		},
		HAB_REVUE_ECHUE: {
			label: 'Revue > 90j',
			cls: 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300'
		},
		HAB_DOUBLON: {
			label: 'Doublon IAM',
			cls: 'bg-slate-500/15 text-slate-700 border-slate-500/30 dark:text-slate-300'
		}
	};

	function bulkRevokeOrphans(): void {
		const targets = reviewRows
			.filter(
				(r) =>
					r.initialIssues.includes('HAB_ORPH_SORTI') ||
					r.initialIssues.includes('HAB_ORPH_INCONNU')
			)
			.map((r) => ({ key: r.key, decision: 'revoke' as const }));
		cockpit.bulkApplyIamDecisions(targets);
	}

	function bulkRestrictExcessHealth(): void {
		const targets = reviewRows
			.filter(
				(r) =>
					r.initialIssues.includes('HAB_SANTE_EXCESSIF') &&
					!r.initialIssues.includes('HAB_ORPH_SORTI') &&
					!r.initialIssues.includes('HAB_ORPH_INCONNU')
			)
			.map((r) => ({ key: r.key, decision: 'restrict_health' as const }));
		cockpit.bulkApplyIamDecisions(targets);
	}

	function bulkRecertifyOverdueLegitimate(): void {
		const targets = reviewRows
			.filter(
				(r) =>
					r.initialIssues.length === 1 && r.initialIssues[0] === 'HAB_REVUE_ECHUE'
			)
			.map((r) => ({ key: r.key, decision: 'approve' as const }));
		cockpit.bulkApplyIamDecisions(targets);
	}
</script>

<div class="space-y-5">
	<!-- Bento Grid KPIs IAM (Avant / Après simulation) -->
	<section class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-emerald-600 uppercase dark:text-emerald-400">
				Conformité IAM simulée
			</p>
			<div class="mt-1 flex items-baseline gap-2">
				<span class="text-2xl font-extrabold text-slate-900 dark:text-white">
					{current.scoreConformiteIam}%
				</span>
				{#if current.scoreConformiteIam !== baseline.scoreConformiteIam}
					<span class="text-xs font-bold text-emerald-600 dark:text-emerald-400">
						(initial : {baseline.scoreConformiteIam}%)
					</span>
				{/if}
			</div>
			<p class="text-[11px] text-slate-500">{current.kpis.habilitationsActives} accès actifs</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-rose-600 uppercase dark:text-rose-400">
				Comptes Orphelins
			</p>
			<p class="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
				{current.kpis.comptesOrphelins}
			</p>
			<p class="text-[11px] text-slate-500">
				{current.kpis.orphelinsSortis} sortis • {current.kpis.orphelinsInconnus} hors RH
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-amber-600 uppercase dark:text-amber-400">
				Accès Santé Excessifs
			</p>
			<p class="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
				{current.kpis.accesExcessifsSante}
			</p>
			<p class="text-[11px] text-slate-500">RGPD Art. 9 / Moindre privilège</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-sky-600 uppercase dark:text-sky-400">
				Revues Échues (&gt; 90j)
			</p>
			<p class="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
				{current.kpis.revuesEchues}
			</p>
			<p class="text-[11px] text-slate-500">Seuil trimestriel dépassé</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<div class="flex items-center justify-between">
				<p class="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
					Campagne en cours
				</p>
				{#if cockpit.iamDecisionsCount > 0}
					<button
						type="button"
						onclick={() => cockpit.resetIamDecisions()}
						class="text-[11px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
					>
						Réinitialiser
					</button>
				{/if}
			</div>
			<p class="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
				{cockpit.iamDecisionsCount} / {reviewRows.length}
			</p>
			<p class="text-[11px] text-slate-500">comptes traités en simulation</p>
		</div>
	</section>

	<!-- Bandeau de simulation rapide de campagne IAM -->
	<section
		class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4"
	>
		<div>
			<h2 class="text-xs font-bold text-emerald-900 uppercase dark:text-emerald-200">
				Simulateur interactif de campagne de recertification IAM
			</h2>
			<p class="mt-0.5 text-xs text-emerald-800/90 dark:text-emerald-300/90">
				Traitez les accès individuellement dans le tableau ou appliquez un lot de remédiation pour
				mesurer l'impact immédiat sur le taux de conformité.
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<button
				type="button"
				onclick={bulkRevokeOrphans}
				class="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-rose-500"
			>
				Révoquer tous les orphelins
			</button>
			<button
				type="button"
				onclick={bulkRestrictExcessHealth}
				class="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-amber-500"
			>
				Retirer Santé aux rôles non autorisés
			</button>
			<button
				type="button"
				onclick={bulkRecertifyOverdueLegitimate}
				class="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-500"
			>
				Recertifier revues &gt; 90j légitimes
			</button>
		</div>
	</section>

	<!-- Filtres de revue -->
	<section
		class="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="grid grid-cols-1 gap-3 lg:grid-cols-12">
			<div class="flex flex-wrap gap-1.5 lg:col-span-6">
				{#each [
					{ id: 'ALL_ISSUES' as const, label: `Tous à auditer (${reviewRows.length})` },
					{ id: 'ORPHANS' as const, label: 'Comptes orphelins' },
					{ id: 'HEALTH_EXCESS' as const, label: 'Accès santé excessifs' },
					{ id: 'OVERDUE_REVIEW' as const, label: 'Revues > 90j' },
					{ id: 'TREATED' as const, label: `Traités (${cockpit.iamDecisionsCount})` }
				] as tab (tab.id)}
					<button
						type="button"
						onclick={() => {
							filterMode = tab.id;
							currentPage = 1;
						}}
						class="rounded-lg px-2.5 py-1.5 text-xs font-semibold transition {filterMode === tab.id
							? 'bg-emerald-600 text-white'
							: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}"
					>
						{tab.label}
					</button>
				{/each}
			</div>

			<div class="lg:col-span-2">
				<label class="sr-only" for="iam-tool-select">Filtrer par outil</label>
				<select
					id="iam-tool-select"
					bind:value={selectedTool}
					onchange={() => (currentPage = 1)}
					class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
				>
					<option value="ALL">Tous les outils SI</option>
					{#each availableTools as t (t)}
						<option value={t}>{t}</option>
					{/each}
				</select>
			</div>

			<div class="flex items-center lg:col-span-2">
				<label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
					<input
						type="checkbox"
						bind:checked={onlyHealthData}
						onchange={() => (currentPage = 1)}
						class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
					/>
					Données santé (Oui)
				</label>
			</div>

			<div class="lg:col-span-2">
				<input
					type="search"
					bind:value={searchQuery}
					oninput={() => (currentPage = 1)}
					placeholder="Matricule, nom, rôle…"
					class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
				/>
			</div>
		</div>
	</section>

	<!-- Tableau interactif de revue des droits -->
	<section
		class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="overflow-x-auto">
			<table class="w-full text-left text-xs">
				<thead
					class="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400"
				>
					<tr>
						<th class="px-4 py-3">Collaborateur & Statut RH</th>
						<th class="px-4 py-3">Outil & Rôle</th>
						<th class="px-4 py-3">Données Santé</th>
						<th class="px-4 py-3">Dernière Revue</th>
						<th class="px-4 py-3">Risques identifiés</th>
						<th class="px-4 py-3 text-right">Décision de revue</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-200/70 dark:divide-slate-800/80">
					{#each paginatedRows as row (row.key)}
						<tr
							class="transition {row.isResolved
								? 'bg-emerald-500/5 dark:bg-emerald-500/10'
								: 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}"
						>
							<td class="px-4 py-3 whitespace-nowrap">
								<div class="flex items-center gap-2">
									<span class="font-mono font-bold text-slate-900 dark:text-white">
										{row.original.matricule}
									</span>
									<span
										class="rounded-md px-1.5 py-0.5 text-[10px] font-semibold {row.statutRh ===
										'Actif'
											? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
											: 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}"
									>
										{row.statutRh}
									</span>
								</div>
								<p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
									{cockpit.displayPersonByMatricule(row.original.matricule)}
									{#if row.dateSortieRh}
										• Sorti le {row.dateSortieRh}
									{/if}
								</p>
							</td>

							<td class="px-4 py-3 whitespace-nowrap">
								<p class="font-mono font-semibold text-slate-800 dark:text-slate-200">
									{row.original.outil}
								</p>
								<p class="text-[11px] text-slate-500 dark:text-slate-400">{row.original.role}</p>
							</td>

							<td class="px-4 py-3 whitespace-nowrap">
								{#if row.decision === 'restrict_health'}
									<span class="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
										Retiré (Non)
									</span>
								{:else if row.original.acces_donnees_sante === 'Oui'}
									<span class="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
										Oui (Art. 9)
									</span>
								{:else}
									<span class="text-slate-400">Non</span>
								{/if}
							</td>

							<td class="px-4 py-3 whitespace-nowrap">
								{#if row.decision === 'approve' || row.decision === 'restrict_health'}
									<span class="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
										2026-12-20 (0j)
									</span>
								{:else if row.joursDepuisRevue === null}
									<span class="font-semibold text-rose-600 dark:text-rose-400">Jamais revu</span>
								{:else}
									<span
										class="font-mono {row.joursDepuisRevue > 90
											? 'font-semibold text-amber-600 dark:text-amber-400'
											: 'text-slate-600 dark:text-slate-300'}"
									>
										{row.original.derniere_revue} ({row.joursDepuisRevue}j)
									</span>
								{/if}
							</td>

							<td class="px-4 py-3">
								<div class="flex flex-wrap gap-1">
									{#each row.initialIssues as code (code)}
										<span
											class="rounded-full border px-2 py-0.5 text-[10px] font-semibold {ISSUE_BADGES[
												code
											].cls} {row.isResolved ? 'line-through opacity-50' : ''}"
										>
											{ISSUE_BADGES[code].label}
										</span>
									{/each}
								</div>
							</td>

							<td class="px-4 py-3 text-right whitespace-nowrap">
								<div class="inline-flex items-center gap-1.5">
									<button
										type="button"
										onclick={() =>
											cockpit.setIamDecision(
												row.key,
												row.decision === 'revoke' ? null : 'revoke'
											)}
										class="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition {row.decision ===
										'revoke'
											? 'bg-rose-600 text-white'
											: 'border border-rose-500/40 text-rose-600 hover:bg-rose-500/10 dark:text-rose-300'}"
									>
										{row.decision === 'revoke' ? 'Révoqué ✓' : 'Révoquer'}
									</button>

									{#if row.original.acces_donnees_sante === 'Oui'}
										<button
											type="button"
											onclick={() =>
												cockpit.setIamDecision(
													row.key,
													row.decision === 'restrict_health' ? null : 'restrict_health'
												)}
											class="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition {row.decision ===
											'restrict_health'
												? 'bg-amber-600 text-white'
												: 'border border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300'}"
										>
											{row.decision === 'restrict_health' ? 'Santé retirée ✓' : 'Retirer Santé'}
										</button>
									{/if}

									<button
										type="button"
										onclick={() =>
											cockpit.setIamDecision(
												row.key,
												row.decision === 'approve' ? null : 'approve'
											)}
										class="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition {row.decision ===
										'approve'
											? 'bg-emerald-600 text-white'
											: 'border border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300'}"
									>
										{row.decision === 'approve' ? 'Recertifié ✓' : 'Valider (90j)'}
									</button>
								</div>
							</td>
						</tr>
					{:else}
						<tr>
							<td colspan="6" class="px-4 py-10 text-center text-xs text-slate-500">
								Aucun compte à afficher pour les critères sélectionnés.
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		{#if totalPages > 1}
			<div
				class="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800"
			>
				<span class="text-slate-500 dark:text-slate-400">
					Page <strong>{currentPage}</strong> sur <strong>{totalPages}</strong> ({filteredRows.length}
					comptes)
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
	</section>
</div>
