<script lang="ts">
	import { page } from '$app/state';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	interface Props {
		mobileOpen: boolean;
		onCloseMobile: () => void;
	}

	let { mobileOpen, onCloseMobile }: Props = $props();

	const navItems = $derived([
		{
			href: '/',
			label: 'Synthèse Exécutive',
			sublabel: 'Vue globale & KPIs',
			badge: `${cockpit.dataQualityReport.scores.global}/100`,
			badgeTone: 'emerald' as const,
			icon: 'grid'
		},
		{
			href: '/qualite',
			label: 'Qualité Référentiel',
			sublabel: 'RH ↔ Mutuelle ↔ Soins',
			badge: String(cockpit.dataQualityReport.resume.totalAnomalies),
			badgeTone: 'amber' as const,
			icon: 'database'
		},
		{
			href: '/habilitations',
			label: 'Revue Habilitations',
			sublabel: 'IAM & Données Santé',
			badge: String(cockpit.accessReport.anomalies.length),
			badgeTone: 'sky' as const,
			icon: 'shield'
		},
		{
			href: '/dora',
			label: 'Pilotage DORA',
			sublabel: 'Incidents TIC & Tiers',
			badge: `${cockpit.doraReport.kpis.incidentsMajeurs} maj.`,
			badgeTone: 'rose' as const,
			icon: 'activity'
		}
	]);

	function isActive(href: string, currentPath: string): boolean {
		if (href === '/') return currentPath === '/';
		return currentPath.startsWith(href);
	}

	const badgeClasses = {
		emerald:
			'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border-emerald-500/30',
		amber:
			'bg-amber-500/15 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border-amber-500/30',
		sky: 'bg-sky-500/15 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border-sky-500/30',
		rose: 'bg-rose-500/15 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border-rose-500/30'
	};
</script>

{#if mobileOpen}
	<button
		type="button"
		aria-label="Fermer le menu latéral"
		onclick={onCloseMobile}
		class="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-xs lg:hidden"
	></button>
{/if}

<aside
	class="fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 dark:border-slate-800/90 dark:bg-slate-900 {mobileOpen
		? 'translate-x-0'
		: '-translate-x-full'}"
>
	<!-- Identité visuelle -->
	<div class="flex h-16 items-center gap-3 border-b border-slate-200 px-5 dark:border-slate-800">
		<div
			class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-sm font-bold text-white shadow-sm"
		>
			QM
		</div>
		<div class="min-w-0">
			<div class="flex items-center gap-2">
				<span class="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
					QualiMut
				</span>
				<span
					class="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-400"
				>
					Audit
				</span>
			</div>
			<p class="truncate text-[11px] text-slate-500 dark:text-slate-400">
				Qualité • IAM Santé • DORA
			</p>
		</div>
	</div>

	<!-- Navigation principale -->
	<nav class="flex-1 space-y-1.5 overflow-y-auto px-3 py-4" aria-label="Navigation principale">
		<p class="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
			Modules de contrôle
		</p>
		{#each navItems as item (item.href)}
			<a
				href={item.href}
				onclick={onCloseMobile}
				class="group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition {isActive(
					item.href,
					page.url.pathname
				)
					? 'bg-emerald-500/10 text-emerald-700 ring-1 ring-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
					: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'}"
			>
				<div class="flex min-w-0 items-center gap-3">
					<span
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition {isActive(
							item.href,
							page.url.pathname
						)
							? 'bg-emerald-600 text-white shadow-xs'
							: 'bg-slate-100 text-slate-500 group-hover:text-slate-800 dark:bg-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200'}"
					>
						{#if item.icon === 'grid'}
							<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<rect x="3" y="3" width="7" height="7" rx="1" />
								<rect x="14" y="3" width="7" height="7" rx="1" />
								<rect x="14" y="14" width="7" height="7" rx="1" />
								<rect x="3" y="14" width="7" height="7" rx="1" />
							</svg>
						{:else if item.icon === 'database'}
							<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<ellipse cx="12" cy="5" rx="9" ry="3" />
								<path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
								<path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3" />
							</svg>
						{:else if item.icon === 'shield'}
							<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
								<path d="m9 12 2 2 4-4" />
							</svg>
						{:else}
							<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
							</svg>
						{/if}
					</span>
					<div class="min-w-0">
						<p class="truncate text-sm font-semibold">{item.label}</p>
						<p class="truncate text-[11px] text-slate-400 dark:text-slate-500">{item.sublabel}</p>
					</div>
				</div>
				<span
					class="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold {badgeClasses[
						item.badgeTone
					]}"
				>
					{item.badge}
				</span>
			</a>
		{/each}
	</nav>

	<!-- Pied de barre latérale : statut du jeu de données -->
	<div class="border-t border-slate-200 p-4 dark:border-slate-800">
		<div class="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
			<div class="flex items-center justify-between gap-2">
				<span class="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
					<span
						class="h-2 w-2 rounded-full {cockpit.datasetMode === 'demo'
							? 'bg-emerald-500'
							: 'bg-sky-500'}"
					></span>
					{cockpit.datasetMode === 'demo' ? 'Mode Démo actif' : 'Lot CSV importé'}
				</span>
				{#if cockpit.datasetMode === 'custom'}
					<button
						type="button"
						onclick={() => void cockpit.loadDemoDataset()}
						class="text-[11px] font-medium text-emerald-600 underline hover:text-emerald-500 dark:text-emerald-400"
					>
						Démo
					</button>
				{/if}
			</div>
			<p class="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
				{cockpit.rhEffectifs.length} RH • {cockpit.mutuelleAdherents.length} Adhérents •
				{cockpit.prestationsSante.length} Soins
			</p>
			<p class="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
				100 % données synthétiques • Arrêté 20/12/2026
			</p>
		</div>
	</div>
</aside>
