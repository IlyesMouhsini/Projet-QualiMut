<script lang="ts">
	import { page } from '$app/state';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	interface Props {
		mobileOpen: boolean;
		onCloseMobile: () => void;
	}

	let { mobileOpen, onCloseMobile }: Props = $props();

	function isActive(href: string, currentPath: string): boolean {
		if (href === '/') return currentPath === '/';
		return currentPath.startsWith(href);
	}

	const navItems = $derived([
		{
			href: '/',
			label: 'Synthèse',
			meta: `${cockpit.dataQualityReport.scores.global}/100`,
			icon: 'grid' as const,
			active: isActive('/', page.url.pathname)
		},
		{
			href: '/qualite',
			label: 'Qualité référentiel',
			meta: String(cockpit.dataQualityReport.resume.totalAnomalies),
			icon: 'database' as const,
			active: isActive('/qualite', page.url.pathname)
		},
		{
			href: '/habilitations',
			label: 'Revue habilitations',
			meta: String(cockpit.accessReport.anomalies.length),
			icon: 'shield' as const,
			active: isActive('/habilitations', page.url.pathname)
		},
		{
			href: '/dora',
			label: 'Pilotage DORA',
			meta: `${cockpit.doraReport.kpis.incidentsMajeurs} maj.`,
			icon: 'activity' as const,
			active: isActive('/dora', page.url.pathname)
		}
	]);
</script>

{#if mobileOpen}
	<button
		type="button"
		aria-label="Fermer le menu latéral"
		onclick={onCloseMobile}
		class="fixed inset-0 z-30 bg-black/50 lg:hidden"
	></button>
{/if}

<aside
	class="qm-transition-transform fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] lg:static lg:translate-x-0 {mobileOpen
		? 'translate-x-0'
		: '-translate-x-full'}"
>
	<!-- Marque sobre (glyphe plat uni + wordmark) -->
	<div class="flex h-16 items-center gap-3 border-b border-[var(--border-hairline)] px-4">
		<div
			class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-on-solid)]"
			aria-hidden="true"
		>
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
				<rect x="4" y="4" width="6" height="6" rx="1" />
				<rect x="14" y="4" width="6" height="6" rx="1" />
				<rect x="4" y="14" width="6" height="6" rx="1" />
				<path d="m14 17 2 2 4-4" />
			</svg>
		</div>
		<div class="min-w-0">
			<span class="block truncate text-base leading-none font-medium text-[var(--text-primary)]">
				QualiMut
			</span>
			<span class="mt-1 block truncate text-xs leading-none text-[var(--text-muted)]">
				Audit interne Mutuelle
			</span>
		</div>
	</div>

	<!-- Navigation principale (lignes 36px, grille 4px, sans badges colorés) -->
	<nav class="flex-1 overflow-y-auto px-3 py-4" aria-label="Navigation principale">
		<p class="mt-2 mb-2 px-3 text-xs text-[var(--text-muted)]">Modules de contrôle</p>
		<div class="space-y-1">
			{#each navItems as item (item.href)}
				<a
					href={item.href}
					onclick={onCloseMobile}
					aria-current={item.active ? 'page' : undefined}
					class="qm-transition-colors group flex h-9 items-center justify-between gap-2 rounded-lg border px-3 text-sm {item.active
						? 'border-[var(--border-hairline)] bg-[var(--bg-raised)] font-medium text-[var(--text-primary)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
						: 'border-transparent font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}"
				>
					<div class="flex min-w-0 items-center gap-2.5">
						<span
							class="flex h-4 w-4 shrink-0 items-center justify-center {item.active
								? 'text-[var(--accent-text)]'
								: 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'}"
						>
							{#if item.icon === 'grid'}
								<svg
									class="h-4 w-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<rect x="3" y="3" width="7" height="7" rx="1" />
									<rect x="14" y="3" width="7" height="7" rx="1" />
									<rect x="14" y="14" width="7" height="7" rx="1" />
									<rect x="3" y="14" width="7" height="7" rx="1" />
								</svg>
							{:else if item.icon === 'database'}
								<svg
									class="h-4 w-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<ellipse cx="12" cy="5" rx="9" ry="3" />
									<path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
									<path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3" />
								</svg>
							{:else if item.icon === 'shield'}
								<svg
									class="h-4 w-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
									<path d="m9 12 2 2 4-4" />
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
									<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
								</svg>
							{/if}
						</span>
						<span class="truncate">{item.label}</span>
					</div>
					<span class="shrink-0 font-mono text-xs tabular-nums text-[var(--text-muted)]">
						{item.meta}
					</span>
				</a>
			{/each}
		</div>
	</nav>

	<!-- Signature d'audit : timbre d'arrêté en monospace -->
	<div class="border-t border-[var(--border-hairline)] p-4">
		<div class="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
			<div class="flex items-center justify-between gap-2">
				<span class="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
					<span
						class="h-1.5 w-1.5 rounded-full {cockpit.datasetMode === 'demo'
							? 'bg-[var(--accent-text)]'
							: 'bg-[var(--sem-warning)]'}"
					></span>
					{cockpit.datasetMode === 'demo' ? 'Jeu démo actif' : 'Lot CSV importé'}
				</span>
				{#if cockpit.datasetMode === 'custom'}
					<button
						type="button"
						onclick={() => void cockpit.loadDemoDataset()}
						class="qm-transition-colors text-xs text-[var(--accent-text)] hover:underline"
					>
						Réinitialiser
					</button>
				{/if}
			</div>
			<p class="mt-2 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
				{cockpit.rhEffectifs.length} RH · {cockpit.mutuelleAdherents.length} adh. ·
				{cockpit.prestationsSante.length} soins
			</p>
			<p class="mt-1 font-mono text-xs tabular-nums text-[var(--text-muted)]">
				Arrêté 20/12/2026 · Synthétique
			</p>
		</div>
	</div>
</aside>
