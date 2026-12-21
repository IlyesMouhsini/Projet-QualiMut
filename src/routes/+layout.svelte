<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import Header from '$lib/components/Header.svelte';
	import ImportCsvModal from '$lib/components/ImportCsvModal.svelte';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	let { children }: { children: Snippet } = $props();
	let mobileMenuOpen = $state(false);
	let initialized = false;

	$effect(() => {
		if (!initialized) {
			initialized = true;
			cockpit.initTheme();
			void cockpit.loadDemoDataset();
		}
	});
</script>

<div class="flex min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
	<Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => (mobileMenuOpen = false)} />

	<div class="flex min-w-0 flex-1 flex-col">
		<Header onOpenMobileMenu={() => (mobileMenuOpen = true)} />

		<main class="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
			{#if cockpit.isLoading}
				<div
					class="flex h-72 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900"
				>
					<div
						class="h-9 w-9 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent"
					></div>
					<p class="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
						Chargement et exécution des contrôles QualiMut…
					</p>
					<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
						Analyse croisée RH, Adhérents, Prestations, Habilitations et Registre DORA
					</p>
				</div>
			{:else if cockpit.loadError}
				<div
					class="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-800 dark:text-rose-200"
				>
					<p class="font-bold">Erreur de chargement des données</p>
					<p class="mt-1 text-xs">{cockpit.loadError}</p>
					<button
						type="button"
						onclick={() => void cockpit.loadDemoDataset()}
						class="mt-4 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
					>
						Réessayer le chargement du Mode Démo
					</button>
				</div>
			{:else}
				{@render children()}
			{/if}
		</main>
	</div>
</div>

<ImportCsvModal />
