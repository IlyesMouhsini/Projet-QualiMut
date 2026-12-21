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

<div class="flex min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
	<Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => (mobileMenuOpen = false)} />

	<div class="flex min-w-0 flex-1 flex-col">
		<Header onOpenMobileMenu={() => (mobileMenuOpen = true)} />

		<main class="mx-auto w-full max-w-[1440px] flex-1 p-6 lg:p-8">
			{#if cockpit.isLoading}
				<div
					class="flex h-72 flex-col items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-8 text-center"
				>
					<div
						class="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent-text)] border-t-transparent"
					></div>
					<p class="mt-4 text-sm font-medium text-[var(--text-primary)]">
						Exécution des contrôles QualiMut
					</p>
					<p class="mt-1 text-xs text-[var(--text-muted)]">
						Rapprochement SIRH, Adhérents, Prestations, Habilitations et Registre DORA
					</p>
				</div>
			{:else if cockpit.loadError}
				<div
					class="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 text-sm"
				>
					<p class="font-medium text-[var(--sem-negative)]">Erreur de chargement des données</p>
					<p class="mt-1 text-xs text-[var(--text-secondary)]">{cockpit.loadError}</p>
					<button
						type="button"
						onclick={() => void cockpit.loadDemoDataset()}
						class="qm-transition-colors mt-4 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-raised)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
					>
						Réessayer le chargement
					</button>
				</div>
			{:else}
				{@render children()}
			{/if}
		</main>
	</div>
</div>

<ImportCsvModal />
