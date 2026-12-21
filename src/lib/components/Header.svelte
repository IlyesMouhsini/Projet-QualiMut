<script lang="ts">
	import { page } from '$app/state';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	interface Props {
		onOpenMobileMenu: () => void;
	}

	let { onOpenMobileMenu }: Props = $props();
	let isExportingExcel = $state(false);
	let exportSuccess = $state(false);

	async function handleExportExcel(): Promise<void> {
		if (isExportingExcel || cockpit.isLoading) return;
		isExportingExcel = true;
		try {
			const { downloadCommitteeExcelReport } = await import('$lib/export/excelReport');
			downloadCommitteeExcelReport({
				datasetMode: cockpit.datasetMode,
				privacyMode: cockpit.privacyMode,
				rhEffectifs: cockpit.rhEffectifs,
				mutuelleAdherents: cockpit.mutuelleAdherents,
				prestationsSante: cockpit.prestationsSante,
				habilitations: cockpit.habilitations,
				dataQualityReport: cockpit.dataQualityReport,
				baselineAccessReport: cockpit.baselineAccessReport,
				accessReport: cockpit.accessReport,
				doraReport: cockpit.doraReport,
				iamDecisions: cockpit.iamDecisions
			});
			exportSuccess = true;
			setTimeout(() => {
				exportSuccess = false;
			}, 2600);
		} finally {
			isExportingExcel = false;
		}
	}

	const pageMeta = $derived.by(() => {
		const path = page.url.pathname;
		if (path.startsWith('/qualite')) {
			return {
				title: 'Contrôles et anomalies référentiel',
				subtitle: 'Croisement SIRH, adhérents mutuelle et prestations santé'
			};
		}
		if (path.startsWith('/habilitations')) {
			return {
				title: "Revue des droits d'accès IAM",
				subtitle: 'Comptes orphelins, données de santé (RGPD Art. 9) et recertification 90 jours'
			};
		}
		if (path.startsWith('/dora')) {
			return {
				title: 'Registre incidents et pilotage DORA',
				subtitle: 'Qualification réglementaire, respect RTO, notifications ACPR et tiers TIC'
			};
		}
		return {
			title: 'Synthèse exécutive',
			subtitle: 'Qualité de données, conformité IAM et résilience opérationnelle DORA'
		};
	});
</script>

<header
	class="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/90 backdrop-blur-sm"
>
	<div class="flex h-16 items-center justify-between gap-4 px-6 lg:px-8">
		<div class="flex min-w-0 items-center gap-3">
			<button
				type="button"
				onclick={onOpenMobileMenu}
				class="qm-transition-colors flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
				aria-label="Ouvrir la navigation"
			>
				<svg
					class="h-4 w-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				>
					<line x1="3" y1="6" x2="21" y2="6" />
					<line x1="3" y1="12" x2="21" y2="12" />
					<line x1="3" y1="18" x2="21" y2="18" />
				</svg>
			</button>
			<div class="min-w-0">
				<h1 class="truncate text-base leading-tight font-medium text-[var(--text-primary)]">
					{pageMeta.title}
				</h1>
				<p class="hidden truncate text-xs text-[var(--text-muted)] sm:block">
					{pageMeta.subtitle}
				</p>
			</div>
		</div>

		<!-- Actions globales : chrome calme, 1 seule action principale -->
		<div class="flex shrink-0 items-center gap-2">
			<button
				type="button"
				onclick={() => cockpit.togglePrivacyMode()}
				aria-pressed={cockpit.privacyMode}
				title="Masquer les noms, prénoms et NIR à l'écran"
				class="qm-transition-colors flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium {cockpit.privacyMode
					? 'border-[var(--border-strong)] bg-[var(--sem-warning-bg)] text-[var(--sem-warning)]'
					: 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
			>
				<svg
					class="h-4 w-4 shrink-0"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					{#if cockpit.privacyMode}
						<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
						<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
						<line x1="1" y1="1" x2="23" y2="23" />
					{:else}
						<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
						<circle cx="12" cy="12" r="3" />
					{/if}
				</svg>
				<span class="hidden md:inline">
					{cockpit.privacyMode ? 'Discrétion RGPD active' : 'Discrétion RGPD'}
				</span>
				<span class="md:hidden">RGPD</span>
			</button>

			<button
				type="button"
				disabled={isExportingExcel || cockpit.isLoading}
				onclick={() => void handleExportExcel()}
				title="Exporter le classeur Excel 4 onglets (Synthese_KPIs, Anomalies_Referentiel, Revue_Habilitations, Registre_DORA)"
				class="qm-transition-colors flex h-9 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
			>
				{#if exportSuccess}
					<svg
						class="h-4 w-4 shrink-0 text-[var(--sem-positive)]"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<polyline points="20 6 9 17 4 12" />
					</svg>
				{:else}
					<svg
						class="h-4 w-4 shrink-0"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
						<polyline points="14 2 14 8 20 8" />
						<path d="M12 18v-6" />
						<path d="m9 15 3 3 3-3" />
					</svg>
				{/if}
				<span class="hidden xl:inline">
					{exportSuccess
						? 'Classeur exporté'
						: isExportingExcel
							? 'Export en cours…'
							: 'Exporter .xlsx'}
				</span>
				<span class="xl:hidden">
					{exportSuccess ? 'Exporté' : '.xlsx'}
				</span>
			</button>

			<button
				type="button"
				onclick={() => (cockpit.importModalOpen = true)}
				class="qm-transition-colors flex h-9 items-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-on-solid)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[var(--accent-hover)] active:scale-[0.98]"
			>
				<svg
					class="h-4 w-4 shrink-0"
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
				<span class="hidden sm:inline">Importer CSV</span>
				<span class="sm:hidden">CSV</span>
			</button>

			<button
				type="button"
				onclick={() => cockpit.toggleTheme()}
				aria-label={cockpit.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
				title={cockpit.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
				class="qm-transition-colors flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
			>
				{#if cockpit.theme === 'dark'}
					<svg
						class="h-4 w-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<circle cx="12" cy="12" r="5" />
						<line x1="12" y1="1" x2="12" y2="3" />
						<line x1="12" y1="21" x2="12" y2="23" />
						<line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
						<line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
						<line x1="1" y1="12" x2="3" y2="12" />
						<line x1="21" y1="12" x2="23" y2="12" />
						<line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
						<line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
					</svg>
				{:else}
					<svg
						class="h-4 w-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
					</svg>
				{/if}
			</button>
		</div>
	</div>

	{#if cockpit.privacyMode}
		<div
			class="flex items-center justify-between gap-4 border-t border-[var(--border-hairline)] bg-[var(--sem-warning-bg)] px-6 py-2 text-xs text-[var(--sem-warning)] lg:px-8"
		>
			<span>
				Protection RGPD activée : noms, prénoms et NIR masqués en temps réel sur tous les écrans
			</span>
			<button
				type="button"
				onclick={() => cockpit.togglePrivacyMode()}
				class="shrink-0 font-medium underline underline-offset-2 hover:no-underline"
			>
				Désactiver
			</button>
		</div>
	{/if}
</header>
