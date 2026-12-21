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
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
		role="dialog"
		aria-modal="true"
		aria-labelledby="import-csv-title"
	>
		<div
			class="w-full max-w-2xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 shadow-[var(--shadow-float)]"
		>
			<div class="flex items-start justify-between gap-4">
				<div>
					<h2 id="import-csv-title" class="text-base font-medium text-[var(--text-primary)]">
						Importer des fichiers CSV à auditer
					</h2>
					<p class="mt-1 text-xs text-[var(--text-muted)]">
						Traitement local dans le navigateur sans envoi réseau
					</p>
				</div>
				<button
					type="button"
					onclick={closeModal}
					class="qm-transition-colors flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
					aria-label="Fermer la fenêtre d'import"
				>
					<svg
						class="h-4 w-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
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
				class="qm-transition-colors mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center {isDragging
					? 'border-[var(--accent-text)] bg-[var(--accent-subtle)]'
					: 'border-[var(--border-strong)] bg-[var(--bg-raised)]'}"
			>
				<svg
					class="h-5 w-5 text-[var(--text-secondary)]"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
					<polyline points="17 8 12 3 7 8" />
					<line x1="12" y1="3" x2="12" y2="15" />
				</svg>
				<p class="mt-3 text-sm font-medium text-[var(--text-primary)]">
					Déposez 1 à 5 fichiers
					<code
						class="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-xs"
					>
						.csv
					</code>
				</p>
				<p class="mt-1 text-xs text-[var(--text-muted)]">
					Détection automatique par en-têtes sur une table isolée ou un lot complet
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
					class="qm-transition-colors mt-4 h-9 rounded-lg bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-on-solid)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
				>
					{isProcessing ? 'Analyse en cours…' : 'Sélectionner des fichiers'}
				</button>
			</div>

			<!-- État actuel des 5 tables en mémoire -->
			<div class="mt-6">
				<p class="text-xs text-[var(--text-muted)]">
					Périmètre chargé ({cockpit.datasetMode === 'demo' ? 'jeu démo' : 'lot personnalisé'})
				</p>
				<div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
					<div
						class="flex h-9 items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs"
					>
						<span class="font-mono text-[var(--text-secondary)]">rh_effectifs.csv</span>
						<span class="font-mono tabular-nums text-[var(--text-primary)]">
							{cockpit.rhEffectifs.length} lignes
						</span>
					</div>
					<div
						class="flex h-9 items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs"
					>
						<span class="font-mono text-[var(--text-secondary)]">mutuelle_adherents.csv</span>
						<span class="font-mono tabular-nums text-[var(--text-primary)]">
							{cockpit.mutuelleAdherents.length} lignes
						</span>
					</div>
					<div
						class="flex h-9 items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs"
					>
						<span class="font-mono text-[var(--text-secondary)]">prestations_sante.csv</span>
						<span class="font-mono tabular-nums text-[var(--text-primary)]">
							{cockpit.prestationsSante.length} lignes
						</span>
					</div>
					<div
						class="flex h-9 items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs"
					>
						<span class="font-mono text-[var(--text-secondary)]">habilitations.csv</span>
						<span class="font-mono tabular-nums text-[var(--text-primary)]">
							{cockpit.habilitations.length} lignes
						</span>
					</div>
					<div
						class="flex h-9 items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs sm:col-span-2"
					>
						<span class="font-mono text-[var(--text-secondary)]">incidents_dora.csv</span>
						<span class="font-mono tabular-nums text-[var(--text-primary)]">
							{cockpit.incidentsDora.length} lignes
						</span>
					</div>
				</div>
			</div>

			<!-- Résultat du dernier import -->
			{#if lastSummary}
				<div class="mt-4 space-y-2">
					{#if lastSummary.importedSlots.length > 0}
						<div
							class="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] p-3 text-xs text-[var(--text-primary)]"
						>
							<p class="font-medium text-[var(--accent-text)]">Tables ré-auditées</p>
							<ul class="mt-1 space-y-1">
								{#each lastSummary.importedSlots as item (item.fileName)}
									<li class="font-mono text-[var(--text-secondary)]">
										{item.fileName} → {item.slot} ({item.rowCount} lignes)
									</li>
								{/each}
							</ul>
						</div>
					{/if}
					{#if lastSummary.rejectedFiles.length > 0}
						<div
							class="rounded-lg border border-[var(--border-hairline)] bg-[var(--sem-negative-bg)] p-3 text-xs text-[var(--sem-negative)]"
						>
							<p class="font-medium">Fichiers ignorés</p>
							<ul class="mt-1 space-y-1">
								{#each lastSummary.rejectedFiles as rej (rej.fileName)}
									<li class="font-mono">{rej.fileName} : {rej.reason}</li>
								{/each}
							</ul>
						</div>
					{/if}
				</div>
			{/if}

			<div
				class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4"
			>
				<button
					type="button"
					onclick={() => void restoreDemo()}
					class="qm-transition-colors h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
				>
					Réinitialiser le jeu démo
				</button>
				<button
					type="button"
					onclick={closeModal}
					class="qm-transition-colors h-9 rounded-lg bg-[var(--text-primary)] px-4 text-xs font-medium text-[var(--bg-page)] hover:opacity-90"
				>
					Fermer
				</button>
			</div>
		</div>
	</div>
{/if}
