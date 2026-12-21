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
				title: 'Contrôles & Anomalies Référentiel',
				subtitle: 'Croisement inter-fichiers SIRH ↔ Adhérents Mutuelle ↔ Prestations Santé'
			};
		}
		if (path.startsWith('/habilitations')) {
			return {
				title: "Revue des Droits d'Accès (IAM)",
				subtitle: 'Comptes orphelins, périmètre Données de Santé (RGPD Art. 9) & recertification 90 jours'
			};
		}
		if (path.startsWith('/dora')) {
			return {
				title: 'Registre Incidents & Pilotage DORA',
				subtitle: 'Qualification réglementaire, suivi RTO, notifications ACPR & risque tiers TIC'
			};
		}
		return {
			title: 'Tableau de bord Synthèse',
			subtitle: 'Supervision consolidée Qualité de Données, Conformité IAM & Résilience Opérationnelle'
		};
	});
</script>

<header
	class="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/90"
>
	<div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
		<div class="flex min-w-0 items-center gap-3">
			<button
				type="button"
				onclick={onOpenMobileMenu}
				class="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
				aria-label="Ouvrir la navigation"
			>
				<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<line x1="3" y1="6" x2="21" y2="6" />
					<line x1="3" y1="12" x2="21" y2="12" />
					<line x1="3" y1="18" x2="21" y2="18" />
				</svg>
			</button>
			<div class="min-w-0">
				<h1 class="truncate text-base font-bold text-slate-900 sm:text-lg dark:text-white">
					{pageMeta.title}
				</h1>
				<p class="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
					{pageMeta.subtitle}
				</p>
			</div>
		</div>

		<!-- Actions globales : Mode Discrétion RGPD, Importer CSV, Toggle Dark/Light -->
		<div class="flex items-center gap-2">
			<button
				type="button"
				onclick={() => cockpit.togglePrivacyMode()}
				aria-pressed={cockpit.privacyMode}
				title="Masquer instantanément les noms, prénoms et NIR à l'écran"
				class="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition {cockpit.privacyMode
					? 'border-amber-500/50 bg-amber-500/15 text-amber-700 shadow-xs dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200'
					: 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800'}"
			>
				<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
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
					{cockpit.privacyMode ? 'Discrétion RGPD : ACTIVE' : 'Mode Discrétion RGPD'}
				</span>
				<span class="md:hidden">RGPD</span>
			</button>

			<button
				type="button"
				disabled={isExportingExcel || cockpit.isLoading}
				onclick={() => void handleExportExcel()}
				title="Générer un classeur Excel 4 onglets (Synthese_KPIs, Anomalies_Referentiel, Revue_Habilitations, Registre_DORA)"
				class="flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-600/20 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
			>
				<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
					<polyline points="14 2 14 8 20 8" />
					<path d="M12 18v-6" />
					<path d="m9 15 3 3 3-3" />
				</svg>
				<span class="hidden xl:inline">
					{exportSuccess
						? 'Reporting exporté ✓'
						: isExportingExcel
							? 'Génération .xlsx…'
							: 'Exporter le Reporting Comité (.xlsx)'}
				</span>
				<span class="xl:hidden">
					{exportSuccess ? 'Exporté ✓' : '.xlsx'}
				</span>
			</button>

			<button
				type="button"
				onclick={() => (cockpit.importModalOpen = true)}
				class="flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500"
			>
				<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
					<polyline points="17 8 12 3 7 8" />
					<line x1="12" y1="3" x2="12" y2="15" />
				</svg>
				<span class="hidden sm:inline">Importer mes CSV</span>
				<span class="sm:hidden">CSV</span>
			</button>

			<button
				type="button"
				onclick={() => cockpit.toggleTheme()}
				aria-label={cockpit.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
				title={cockpit.theme === 'dark' ? 'Activer le Light Mode' : 'Activer le Dark Mode'}
				class="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
			>
				{#if cockpit.theme === 'dark'}
					<!-- Icône Soleil -->
					<svg class="h-4 w-4 text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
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
					<!-- Icône Lune -->
					<svg class="h-4 w-4 text-slate-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
					</svg>
				{/if}
			</button>
		</div>
	</div>

	{#if cockpit.privacyMode}
		<div
			class="flex items-center justify-between gap-2 border-t border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-[11px] font-medium text-amber-800 sm:px-6 dark:text-amber-200"
		>
			<span>
				Protection RGPD activée : les noms, prénoms et numéros NIR sont anonymisés en temps réel sur
				tous les écrans.
			</span>
			<button
				type="button"
				onclick={() => cockpit.togglePrivacyMode()}
				class="shrink-0 font-semibold underline hover:no-underline"
			>
				Désactiver
			</button>
		</div>
	{/if}
</header>
