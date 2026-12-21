<script lang="ts">
	import type { ChartData } from 'chart.js/auto';
	import ChartCanvas from '$lib/components/ChartCanvas.svelte';
	import type { NiveauRisquePrestataire } from '$lib/engine';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	const dora = $derived(cockpit.doraReport);

	let incidentFilter = $state<'ALL' | 'MAJEUR' | 'RTO_KO'>('ALL');
	let providerFilter = $state<string>('ALL');

	const majorIncidents = $derived(
		dora.incidents.filter((inc) => inc.qualification === 'Majeur')
	);

	const filteredIncidents = $derived.by(() => {
		return dora.incidents.filter((inc) => {
			if (incidentFilter === 'MAJEUR' && inc.qualification !== 'Majeur') return false;
			if (incidentFilter === 'RTO_KO' && inc.rtoRespecte) return false;
			if (providerFilter !== 'ALL' && inc.prestataire_tic !== providerFilter) return false;
			return true;
		});
	});

	const providerExposureChartData = $derived<ChartData>({
		labels: dora.expositionPrestataires.map((p) => p.prestataire),
		datasets: [
			{
				label: 'Durée cumulée (min)',
				data: dora.expositionPrestataires.map((p) => p.dureeCumuleeMinutes),
				backgroundColor: '#10b981',
				borderRadius: 6
			},
			{
				label: 'Adhérents impactés cumulés',
				data: dora.expositionPrestataires.map((p) => p.adherentsImpactesCumules),
				backgroundColor: '#38bdf8',
				borderRadius: 6
			}
		]
	});

	function formatDateTimeFr(iso: string): string {
		const cleaned = iso.replace('T', ' ').slice(0, 16);
		const [datePart, timePart] = cleaned.split(' ');
		if (!datePart) return iso;
		const [y, m, d] = datePart.split('-');
		if (!y || !m || !d) return iso;
		return `${d}/${m}/${y} ${timePart ?? ''}`.trim();
	}

	function riskBadgeClass(risk: NiveauRisquePrestataire): string {
		if (risk === 'Critique') {
			return 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300';
		}
		if (risk === 'Élevé') {
			return 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300';
		}
		if (risk === 'Modéré') {
			return 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300';
		}
		return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300';
	}
</script>

<div class="space-y-6">
	<!-- Bento Grid KPIs DORA -->
	<section class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-rose-600 uppercase dark:text-rose-400">
				Incidents Majeurs DORA
			</p>
			<p class="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
				{dora.kpis.incidentsMajeurs}
			</p>
			<p class="text-xs text-slate-500">
				sur {dora.kpis.totalIncidents} incidents TIC enregistrés
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-emerald-600 uppercase dark:text-emerald-400">
				Respect du RTO ({dora.seuils.rtoCibleMinutes} min)
			</p>
			<p class="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
				{dora.kpis.tauxRespectRtoPct}%
			</p>
			<p class="text-xs text-slate-500">
				{dora.kpis.incidentsRtoDepasse} dépassement(s) de RTO
			</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-amber-600 uppercase dark:text-amber-400">
				Notifications ACPR à soumettre
			</p>
			<p class="mt-1 text-3xl font-extrabold text-rose-600 dark:text-rose-400">
				{dora.kpis.notificationsAcprManquantes}
			</p>
			<p class="text-xs text-slate-500">Incidents majeurs non notifiés ACPR</p>
		</div>

		<div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
			<p class="text-[11px] font-semibold text-sky-600 uppercase dark:text-sky-400">
				Tiers TIC Critiques / Élevés
			</p>
			<p class="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
				{dora.kpis.prestatairesCritiquesOuEleves}
			</p>
			<p class="text-xs text-slate-500">
				Indisponibilité totale : {dora.kpis.dureeTotaleMinutes} min
			</p>
		</div>
	</section>

	<!-- Simulateur interactif de seuils DORA + Graphique Prestataires -->
	<section class="grid grid-cols-1 gap-4 xl:grid-cols-12">
		<!-- Simulateur de seuils DORA -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-5 dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="flex items-start justify-between gap-2">
				<div>
					<span
						class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 uppercase dark:text-emerald-300"
					>
						Simulateur Réglementaire
					</span>
					<h2 class="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
						Paramétrage des Seuils de Qualification DORA
					</h2>
					<p class="text-xs text-slate-500 dark:text-slate-400">
						Ajustez les seuils RTS pour tester la sensibilité du registre d'incidents.
					</p>
				</div>
				<button
					type="button"
					onclick={() => cockpit.resetDoraThresholds()}
					class="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
				>
					Par défaut
				</button>
			</div>

			<div class="mt-5 space-y-4 text-xs">
				<!-- Curseur Durée majeure -->
				<div>
					<div class="flex justify-between font-medium">
						<label for="slider-duree" class="text-slate-700 dark:text-slate-300">
							Seuil de durée Incident Majeur
						</label>
						<span class="font-mono font-bold text-emerald-600 dark:text-emerald-400">
							{cockpit.doraThresholds.dureeMajeureMinutes} min
						</span>
					</div>
					<input
						id="slider-duree"
						type="range"
						min="30"
						max="360"
						step="5"
						bind:value={cockpit.doraThresholds.dureeMajeureMinutes}
						class="mt-1.5 w-full accent-emerald-600"
					/>
					<div class="flex justify-between text-[10px] text-slate-400">
						<span>30 min (strict)</span>
						<span>120 min (défaut)</span>
						<span>360 min (6h)</span>
					</div>
				</div>

				<!-- Curseur Adhérents impactés -->
				<div>
					<div class="flex justify-between font-medium">
						<label for="slider-adherents" class="text-slate-700 dark:text-slate-300">
							Seuil d'adhérents impactés
						</label>
						<span class="font-mono font-bold text-emerald-600 dark:text-emerald-400">
							{cockpit.doraThresholds.adherentsImpactesMajeur} bénéficiaires
						</span>
					</div>
					<input
						id="slider-adherents"
						type="range"
						min="30"
						max="900"
						step="10"
						bind:value={cockpit.doraThresholds.adherentsImpactesMajeur}
						class="mt-1.5 w-full accent-emerald-600"
					/>
					<div class="flex justify-between text-[10px] text-slate-400">
						<span>30 adh.</span>
						<span>200 adh. (~10%)</span>
						<span>900 adh.</span>
					</div>
				</div>

				<!-- Curseur RTO cible -->
				<div>
					<div class="flex justify-between font-medium">
						<label for="slider-rto" class="text-slate-700 dark:text-slate-300">
							Objectif RTO cible (Recovery Time Objective)
						</label>
						<span class="font-mono font-bold text-sky-600 dark:text-sky-400">
							{cockpit.doraThresholds.rtoCibleMinutes} min
						</span>
					</div>
					<input
						id="slider-rto"
						type="range"
						min="30"
						max="300"
						step="5"
						bind:value={cockpit.doraThresholds.rtoCibleMinutes}
						class="mt-1.5 w-full accent-sky-500"
					/>
				</div>

				<!-- Switch Perte de données -->
				<label
					class="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
				>
					<div>
						<p class="font-semibold text-slate-800 dark:text-slate-200">
							Perte / Intégrité de données = Majeur immédiat
						</p>
						<p class="text-[11px] text-slate-500">
							Qualifie d'office tout incident avec perte_donnees = Oui
						</p>
					</div>
					<input
						type="checkbox"
						bind:checked={cockpit.doraThresholds.perteDonneesToujoursMajeur}
						class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
					/>
				</label>
			</div>
		</div>

		<!-- Graphique & Concentration par Prestataire TIC -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-7 dark:border-slate-800 dark:bg-slate-900"
		>
			<h2 class="text-sm font-bold text-slate-900 dark:text-white">
				Risque de Concentration par Prestataire TIC (Chapitre V DORA)
			</h2>
			<p class="text-xs text-slate-500 dark:text-slate-400">
				Comparaison de l'indisponibilité cumulée (minutes) et du volume d'adhérents touchés
			</p>
			<div class="mt-3">
				<ChartCanvas
					type="bar"
					data={providerExposureChartData}
					heightClass="h-64"
					ariaLabel="Graphique comparant l'exposition par prestataire TIC"
				/>
			</div>
		</div>
	</section>

	<!-- Cartographie détaillée des prestataires TIC -->
	<section
		class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
			<h2 class="text-sm font-bold text-slate-900 dark:text-white">
				Vue par Prestataire TIC Critique
			</h2>
		</div>
		<div class="overflow-x-auto">
			<table class="w-full text-left text-xs">
				<thead
					class="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400"
				>
					<tr>
						<th class="px-4 py-2.5">Prestataire TIC</th>
						<th class="px-4 py-2.5">Niveau de Risque</th>
						<th class="px-4 py-2.5">Incidents (Majeurs)</th>
						<th class="px-4 py-2.5">Durée Cumulée (% total)</th>
						<th class="px-4 py-2.5">Respect RTO</th>
						<th class="px-4 py-2.5">Services Métier Impactés</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-200/70 dark:divide-slate-800/80">
					{#each dora.expositionPrestataires as p (p.prestataire)}
						<tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
							<td class="px-4 py-3 whitespace-nowrap">
								<div class="flex items-center gap-2">
									<span class="font-bold text-slate-900 dark:text-white">{p.prestataire}</span>
									<span
										class="rounded px-1.5 py-0.5 text-[10px] font-medium {p.estTiersExterne
											? 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
											: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}"
									>
										{p.estTiersExterne ? 'Tiers externe' : 'Interne'}
									</span>
								</div>
							</td>
							<td class="px-4 py-3 whitespace-nowrap">
								<span
									class="rounded-full border px-2.5 py-0.5 text-[10px] font-bold {riskBadgeClass(
										p.niveauRisque
									)}"
								>
									{p.niveauRisque}
								</span>
							</td>
							<td class="px-4 py-3 font-mono whitespace-nowrap">
								{p.totalIncidents} dont
								<strong
									class={p.incidentsMajeurs > 0
										? 'text-rose-600 dark:text-rose-400'
										: 'text-slate-500'}
								>
									{p.incidentsMajeurs} majeur(s)
								</strong>
								{#if p.incidentsPerteDonnees > 0}
									<span class="ml-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
										• Perte données
									</span>
								{/if}
							</td>
							<td class="px-4 py-3 font-mono whitespace-nowrap">
								<strong>{p.dureeCumuleeMinutes} min</strong> ({p.partIndisponibiliteTotalePct}%)
							</td>
							<td class="px-4 py-3 font-mono whitespace-nowrap">
								<span
									class={p.tauxRespectRtoPct < 100
										? 'font-bold text-amber-600 dark:text-amber-400'
										: 'text-emerald-600 dark:text-emerald-400'}
								>
									{p.tauxRespectRtoPct}%
								</span>
							</td>
							<td class="px-4 py-3 text-slate-600 dark:text-slate-300">
								{p.servicesImpactes.join(', ')}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<!-- Calendrier réglementaire des notifications ACPR (Incidents Majeurs) -->
	<section
		class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<h2 class="text-sm font-bold text-slate-900 dark:text-white">
					Calendrier des Notifications Réglementaires ACPR (Article 19 DORA)
				</h2>
				<p class="text-xs text-slate-500 dark:text-slate-400">
					Échéances légales calculées pour les {majorIncidents.length} incident(s) qualifié(s)
					Majeur(s)
				</p>
			</div>
			<span class="text-xs font-medium text-slate-500">
				Jalons : T+4h (Initiale) → T+72h (Intermédiaire) → T+30j (Rapport final)
			</span>
		</div>

		<div class="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
			{#each majorIncidents as inc (inc.id_incident)}
				{#if inc.delaisNotification}
					<div
						class="rounded-xl border p-4 {inc.delaisNotification.alerteNotificationRequise
							? 'border-rose-500/40 bg-rose-500/5'
							: 'border-emerald-500/30 bg-emerald-500/5'}"
					>
						<div class="flex items-start justify-between gap-2">
							<div>
								<span class="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
									{inc.id_incident}
								</span>
								<p class="text-xs font-semibold text-slate-700 dark:text-slate-200">
									{inc.service_impacte} ({inc.prestataire_tic})
								</p>
							</div>
							<span
								class="rounded-full px-2 py-0.5 text-[10px] font-bold {inc.delaisNotification
									.alerteNotificationRequise
									? 'bg-rose-600 text-white'
									: 'bg-emerald-600 text-white'}"
							>
								{inc.delaisNotification.dejaNotifieAcpr ? 'Notifié ACPR ✓' : 'À notifier ACPR !'}
							</span>
						</div>

						<div class="mt-2 flex flex-wrap gap-1">
							{#each inc.criteresDeclenches as crit (crit)}
								<span
									class="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
								>
									{crit}
								</span>
							{/each}
						</div>

						<ol class="mt-3 space-y-2 border-l-2 border-slate-300 pl-3 text-xs dark:border-slate-700">
							<li>
								<span class="text-[10px] font-semibold text-slate-400 uppercase">
									T0 • Début incident
								</span>
								<p class="font-mono font-semibold">{formatDateTimeFr(inc.date_debut)}</p>
							</li>
							<li>
								<span class="text-[10px] font-semibold text-amber-600 uppercase dark:text-amber-400">
									T+{dora.seuils.delaiNotificationInitialeHeures}h • Notification initiale
								</span>
								<p class="font-mono font-semibold">
									{formatDateTimeFr(inc.delaisNotification.echeanceInitiale)}
								</p>
							</li>
							<li>
								<span class="text-[10px] font-semibold text-sky-600 uppercase dark:text-sky-400">
									T+{dora.seuils.delaiNotificationIntermediaireHeures}h • Rapport intermédiaire
								</span>
								<p class="font-mono font-semibold">
									{formatDateTimeFr(inc.delaisNotification.echeanceIntermediaire)}
								</p>
							</li>
							<li>
								<span class="text-[10px] font-semibold text-emerald-600 uppercase dark:text-emerald-400">
									T+{dora.seuils.delaiNotificationFinaleJours}j • Rapport final (RCA)
								</span>
								<p class="font-mono font-semibold">
									{formatDateTimeFr(inc.delaisNotification.echeanceFinale)}
								</p>
							</li>
						</ol>
					</div>
				{/if}
			{:else}
				<p class="col-span-3 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500 dark:bg-slate-950/50">
					Aucun incident ne franchit les seuils Majeurs DORA actuellement simulés.
				</p>
			{/each}
		</div>
	</section>

	<!-- Registre complet filtrable des incidents TIC -->
	<section
		class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
			<h2 class="text-sm font-bold text-slate-900 dark:text-white">
				Registre Complet des Incidents TIC ({filteredIncidents.length})
			</h2>
			<div class="flex flex-wrap items-center gap-2">
				{#each [
					{ id: 'ALL' as const, label: 'Tous' },
					{ id: 'MAJEUR' as const, label: `Majeurs (${dora.kpis.incidentsMajeurs})` },
					{ id: 'RTO_KO' as const, label: `RTO dépassé (${dora.kpis.incidentsRtoDepasse})` }
				] as f (f.id)}
					<button
						type="button"
						onclick={() => (incidentFilter = f.id)}
						class="rounded-lg px-2.5 py-1 text-xs font-semibold transition {incidentFilter === f.id
							? 'bg-emerald-600 text-white'
							: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}"
					>
						{f.label}
					</button>
				{/each}
				<select
					aria-label="Filtrer par prestataire TIC"
					bind:value={providerFilter}
					class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
				>
					<option value="ALL">Tous prestataires</option>
					{#each dora.expositionPrestataires as p (p.prestataire)}
						<option value={p.prestataire}>{p.prestataire}</option>
					{/each}
				</select>
			</div>
		</div>

		<div class="overflow-x-auto">
			<table class="w-full text-left text-xs">
				<thead
					class="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400"
				>
					<tr>
						<th class="px-4 py-2.5">Incident & Début</th>
						<th class="px-4 py-2.5">Qualification DORA</th>
						<th class="px-4 py-2.5">Service & Prestataire</th>
						<th class="px-4 py-2.5">Durée & RTO</th>
						<th class="px-4 py-2.5">Impact Adhérents</th>
						<th class="px-4 py-2.5">Perte Données</th>
						<th class="px-4 py-2.5">Statut</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-200/70 dark:divide-slate-800/80">
					{#each filteredIncidents as inc (inc.id_incident)}
						<tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
							<td class="px-4 py-2.5 whitespace-nowrap">
								<p class="font-mono font-bold text-slate-900 dark:text-white">{inc.id_incident}</p>
								<p class="font-mono text-[11px] text-slate-500">{formatDateTimeFr(inc.date_debut)}</p>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<span
									class="rounded-full border px-2 py-0.5 text-[10px] font-bold {inc.qualification ===
									'Majeur'
										? 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300'
										: 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}"
								>
									{inc.qualification}
								</span>
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								<p class="font-semibold text-slate-800 dark:text-slate-200">{inc.service_impacte}</p>
								<p class="text-[11px] text-slate-500">{inc.prestataire_tic}</p>
							</td>
							<td class="px-4 py-2.5 font-mono whitespace-nowrap">
								<span class="font-bold">{inc.duree_minutes} min</span>
								{#if !inc.rtoRespecte}
									<span class="ml-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
										(+{inc.depassementRtoMinutes}m RTO)
									</span>
								{:else}
									<span class="ml-1 text-[10px] text-emerald-600 dark:text-emerald-400">
										RTO OK
									</span>
								{/if}
							</td>
							<td class="px-4 py-2.5 font-mono whitespace-nowrap">
								{inc.adherents_impactes}
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap">
								{#if inc.perte_donnees === 'Oui'}
									<span class="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
										Oui
									</span>
								{:else}
									<span class="text-slate-400">Non</span>
								{/if}
							</td>
							<td class="px-4 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
								{inc.statut}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</div>
