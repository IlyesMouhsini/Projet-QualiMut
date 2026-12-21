<script lang="ts">
	import { cockpit, type ImportSummary } from '$lib/stores/cockpit.svelte';

	let isDragging = $state(false);
	let isProcessing = $state(false);
	let lastSummary = $state<ImportSummary | null>(null);
	let fileInputEl = $state<HTMLInputElement | null>(null);

	function closeModal(): void {
		cockpit.importModalOpen = false;
	}

	async function handleFiles(fileList: FileList | null): Promise<void> {
		if (!fileList || fileList.length === 0) return;
		isProcessing = true;
		try {
			const files = Array.from(fileList);
			lastSummary = await cockpit.importCustomFiles(files);
		} finally {
			isProcessing = false;
			if (fileInputEl) {
				fileInputEl.value = '';
			}
		}
	}

	function handleDrop(event: DragEvent): void {
		event.preventDefault();
		isDragging = false;
		void handleFiles(event.dataTransfer?.files ?? null);
	}

	async function restoreDemo(): Promise<void> {
		lastSummary = null;
		await cockpit.loadDemoDataset();
		closeModal();
	}
</script>

{#if cockpit.importModalOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
		role="dialog"
		aria-modal="true"
		aria-labelledby="import-csv-title"
	>
		<div
			class="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="flex items-start justify-between gap-4">
				<div>
					<h2 id="import-csv-title" class="text-lg font-semibold text-slate-900 dark:text-white">
						Importer un lot de fichiers CSV à auditer
					</h2>
					<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
						Traitement 100 % client-side dans le navigateur (0 serveur, aucune donnée transmise sur
						le réseau).
					</p>
				</div>
				<button
					type="button"
					onclick={closeModal}
					class="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
					aria-label="Fermer la fenêtre d'import"
				>
					<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M18 6 6 18M6 6l12 12" />
					</svg>
				</button>
			</div>

			<!-- Zone de dépôt CSV -->
			<div
				role="region"
				aria-label="Zone de dépôt de fichiers CSV"
				ondragover={(e) => {
					e.preventDefault();
					isDragging = true;
				}}
				ondragleave={() => (isDragging = false)}
				ondrop={handleDrop}
				class="mt-5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition {isDragging
					? 'border-emerald-500 bg-emerald-500/10'
					: 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/60'}"
			>
				<svg
					class="h-9 w-9 text-emerald-600 dark:text-emerald-400"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.75"
				>
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
					<polyline points="17 8 12 3 7 8" />
					<line x1="12" y1="3" x2="12" y2="15" />
				</svg>
				<p class="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
					Glissez-déposez 1 à 5 fichiers <code class="rounded bg-slate-200 px-1.5 py-0.5 text-xs dark:bg-slate-800">.csv</code> ici
				</p>
				<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
					Détection automatique par les colonnes d'en-tête (vous pouvez remplacer une seule table ou
					le lot complet).
				</p>

				<input
					bind:this={fileInputEl}
					type="file"
					accept=".csv,text/csv"
					multiple
					class="hidden"
					onchange={(e) => void handleFiles(e.currentTarget.files)}
				/>
				<button
					type="button"
					disabled={isProcessing}
					onclick={() => fileInputEl?.click()}
					class="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 disabled:opacity-50"
				>
					{isProcessing ? 'Analyse en cours…' : 'Parcourir mes fichiers CSV'}
				</button>
			</div>

			<!-- État actuel des 5 tables en mémoire -->
			<div class="mt-5">
				<p class="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
					Périmètre actuellement chargé ({cockpit.datasetMode === 'demo'
						? 'Mode Démo préchargé'
						: 'Lot personnalisé'})
				</p>
				<div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
					<div class="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
						<span class="font-mono text-slate-700 dark:text-slate-300">rh_effectifs.csv</span>
						<span class="font-semibold text-emerald-600 dark:text-emerald-400">{cockpit.rhEffectifs.length} lignes</span>
					</div>
					<div class="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
						<span class="font-mono text-slate-700 dark:text-slate-300">mutuelle_adherents.csv</span>
						<span class="font-semibold text-emerald-600 dark:text-emerald-400">{cockpit.mutuelleAdherents.length} lignes</span>
					</div>
					<div class="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
						<span class="font-mono text-slate-700 dark:text-slate-300">prestations_sante.csv</span>
						<span class="font-semibold text-emerald-600 dark:text-emerald-400">{cockpit.prestationsSante.length} lignes</span>
					</div>
					<div class="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
						<span class="font-mono text-slate-700 dark:text-slate-300">habilitations.csv</span>
						<span class="font-semibold text-emerald-600 dark:text-emerald-400">{cockpit.habilitations.length} lignes</span>
					</div>
					<div class="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-2 dark:border-slate-800">
						<span class="font-mono text-slate-700 dark:text-slate-300">incidents_dora.csv</span>
						<span class="font-semibold text-emerald-600 dark:text-emerald-400">{cockpit.incidentsDora.length} lignes</span>
					</div>
				</div>
			</div>

			<!-- Résultat du dernier import -->
			{#if lastSummary}
				<div class="mt-4 space-y-2">
					{#if lastSummary.importedSlots.length > 0}
						<div class="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
							<p class="font-semibold">Tables ré-auditées avec succès :</p>
							<ul class="mt-1 list-inside list-disc">
								{#each lastSummary.importedSlots as item (item.fileName)}
									<li>
										<span class="font-mono">{item.fileName}</span> → <strong>{item.slot}</strong> ({item.rowCount} lignes)
									</li>
								{/each}
							</ul>
						</div>
					{/if}
					{#if lastSummary.rejectedFiles.length > 0}
						<div class="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-300">
							<p class="font-semibold">Fichiers ignorés :</p>
							<ul class="mt-1 list-inside list-disc">
								{#each lastSummary.rejectedFiles as rej (rej.fileName)}
									<li><span class="font-mono">{rej.fileName}</span> : {rej.reason}</li>
								{/each}
							</ul>
						</div>
					{/if}
				</div>
			{/if}

			<div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
				<button
					type="button"
					onclick={() => void restoreDemo()}
					class="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
				>
					Réinitialiser le Mode Démo (1 200 salariés)
				</button>
				<button
					type="button"
					onclick={closeModal}
					class="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
				>
					Fermer et consulter le cockpit
				</button>
			</div>
		</div>
	</div>
{/if}
