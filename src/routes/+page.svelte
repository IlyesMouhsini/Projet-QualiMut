<script lang="ts">
	import type { ChartData } from 'chart.js/auto';
	import ChartCanvas from '$lib/components/ChartCanvas.svelte';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	const dq = $derived(cockpit.dataQualityReport);
	const iam = $derived(cockpit.accessReport);
	const iamBase = $derived(cockpit.baselineAccessReport);
	const dora = $derived(cockpit.doraReport);

	const eurFormatter = new Intl.NumberFormat('fr-FR', {
		style: 'currency',
		currency: 'EUR',
		maximumFractionDigits: 0
	});

	const damaDimensions = $derived([
		{ label: 'Complétude', score: dq.scores.completude, count: dq.resume.parDimension['Complétude'] },
		{ label: 'Unicité', score: dq.scores.unicite, count: dq.resume.parDimension['Unicité'] },
		{ label: 'Validité', score: dq.scores.validite, count: dq.resume.parDimension['Validité'] },
		{ label: 'Cohérence', score: dq.scores.coherence, count: dq.resume.parDimension['Cohérence'] }
	]);

	const qualitySeverityChartData = $derived<ChartData<'doughnut'>>({
		labels: ['Critiques', 'Majeures', 'Mineures'],
		datasets: [
			{
				label: 'Anomalies Qualité',
				data: [dq.resume.critiques, dq.resume.majeures, dq.resume.mineures],
				backgroundColor: ['#f43f5e', '#f59e0b', '#38bdf8'],
				borderWidth: 0,
				hoverOffset: 6
			}
		]
	});

	const iamCategoryChartData = $derived<ChartData>({
		labels: [
			'Orphelins sortis',
			'Matricules inconnus',
			'Accès santé excessifs',
			'Revues > 90j',
			'Doublons IAM'
		],
		datasets: [
			{
				label: 'Écarts actifs',
				data: [
					iam.kpis.orphelinsSortis,
					iam.kpis.orphelinsInconnus,
					iam.kpis.accesExcessifsSante,
					iam.kpis.revuesEchues,
					iam.kpis.doublonsActifs
				],
				backgroundColor: ['#f43f5e', '#fb7185', '#f59e0b', '#38bdf8', '#94a3b8'],
				borderRadius: 6
			}
		]
	});

	const doraProviderChartData = $derived<ChartData>({
		labels: dora.expositionPrestataires.map((p) => p.prestataire),
		datasets: [
			{
				label: 'Indisponibilité cumulée (min)',
				data: dora.expositionPrestataires.map((p) => p.dureeCumuleeMinutes),
				backgroundColor: dora.expositionPrestataires.map((p) =>
					p.niveauRisque === 'Critique'
						? '#f43f5e'
						: p.niveauRisque === 'Élevé'
							? '#f59e0b'
							: '#10b981'
				),
				borderRadius: 6
			}
		]
	});

	const topCriticalQuality = $derived(
		dq.anomalies.filter((a) => a.gravite === 'Critique').slice(0, 3)
	);
	const topMajorIncidents = $derived(
		dora.incidents.filter((i) => i.qualification === 'Majeur').slice(0, 3)
	);
</script>

<div class="space-y-6">
	<!-- Bento Grid KPIs principaux -->
	<section aria-label="Indicateurs clés de synthèse" class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
		<!-- KPI 1 : Score Qualité /100 + 4 piliers DAMA (5 colonnes sur XL) -->
		<div
			class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-5 dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="flex items-start justify-between gap-4">
				<div>
					<span
						class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
					>
						Indice DAMA-DMBOK
					</span>
					<h2 class="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400">
						Score Qualité Global Référentiel
					</h2>
					<div class="mt-1 flex items-baseline gap-2">
						<span class="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
							{dq.scores.global}
						</span>
						<span class="text-base font-semibold text-slate-400">/ 100</span>
					</div>
				</div>
				<a
					href="/qualite"
					class="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
				>
					Inspecter →
				</a>
			</div>

			<div class="mt-5 grid grid-cols-2 gap-3">
				{#each damaDimensions as dim (dim.label)}
					<div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
						<div class="flex items-center justify-between text-xs">
							<span class="font-medium text-slate-600 dark:text-slate-300">{dim.label}</span>
							<span class="font-bold text-slate-900 dark:text-white">{dim.score}%</span>
						</div>
						<div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
							<div
								class="h-full rounded-full bg-emerald-500 transition-all"
								style="width: {Math.min(100, Math.max(0, dim.score))}%"
							></div>
						</div>
						<p class="mt-1 text-[10px] text-slate-400">{dim.count} écart(s)</p>
					</div>
				{/each}
			</div>
		</div>

		<!-- KPI 2 : Anomalies Critiques & Enjeu financier (7 colonnes / 3 cards sur XL) -->
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:col-span-7">
			<!-- Card Anomalies critiques -->
			<div
				class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
			>
				<div>
					<div class="flex items-center justify-between">
						<span class="text-xs font-semibold text-rose-600 uppercase dark:text-rose-400">
							Risque Métier
						</span>
						<span class="h-2.5 w-2.5 rounded-full bg-rose-500"></span>
					</div>
					<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">Anomalies critiques</p>
					<p class="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
						{dq.resume.critiques}
					</p>
					<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
						sur <strong>{dq.resume.totalAnomalies}</strong> écarts détectés
					</p>
				</div>
				<div class="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
					<p class="text-[11px] text-slate-500 dark:text-slate-400">Indu prestations estimé</p>
					<p class="text-sm font-bold text-rose-600 dark:text-rose-400">
						{eurFormatter.format(dq.resume.montantInduEstime)}
					</p>
				</div>
			</div>

			<!-- Card Conformité Habilitations -->
			<div
				class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
			>
				<div>
					<div class="flex items-center justify-between">
						<span class="text-xs font-semibold text-sky-600 uppercase dark:text-sky-400">
							IAM & RGPD Santé
						</span>
						<span class="h-2.5 w-2.5 rounded-full bg-sky-500"></span>
					</div>
					<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">Conformité habilitations</p>
					<div class="mt-1 flex items-baseline gap-2">
						<p class="text-3xl font-extrabold text-slate-900 dark:text-white">
							{iam.scoreConformiteIam}%
						</p>
						{#if cockpit.iamDecisionsCount > 0}
							<span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
								(+{(iam.scoreConformiteIam - iamBase.scoreConformiteIam).toFixed(1)} pts)
							</span>
						{/if}
					</div>
					<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
						<strong>{iam.kpis.comptesOrphelins}</strong> comptes orphelins actifs
					</p>
				</div>
				<div class="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
					<p class="text-[11px] text-slate-500 dark:text-slate-400">Accès santé excessifs</p>
					<a
						href="/habilitations"
						class="text-sm font-bold text-amber-600 hover:underline dark:text-amber-400"
					>
						{iam.kpis.accesExcessifsSante} compte(s) à traiter →
					</a>
				</div>
			</div>

			<!-- Card Incidents Majeurs DORA -->
			<div
				class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
			>
				<div>
					<div class="flex items-center justify-between">
						<span class="text-xs font-semibold text-amber-600 uppercase dark:text-amber-400">
							Résilience DORA
						</span>
						<span class="h-2.5 w-2.5 rounded-full bg-amber-500"></span>
					</div>
					<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">Incidents majeurs DORA</p>
					<p class="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
						{dora.kpis.incidentsMajeurs}
					</p>
					<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
						Respect RTO : <strong>{dora.kpis.tauxRespectRtoPct}%</strong> ({dora.seuils.rtoCibleMinutes} min)
					</p>
				</div>
				<div class="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
					<p class="text-[11px] text-slate-500 dark:text-slate-400">Notifications ACPR à émettre</p>
					<a
						href="/dora"
						class="text-sm font-bold text-rose-600 hover:underline dark:text-rose-400"
					>
						{dora.kpis.notificationsAcprManquantes} alerte(s) active(s) →
					</a>
				</div>
			</div>
		</div>
	</section>

	<!-- Bento Grid Graphiques Chart.js -->
	<section aria-label="Visualisations analytiques" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
		<!-- Graphique 1 : Répartition gravité Qualité -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="mb-3 flex items-center justify-between">
				<div>
					<h3 class="text-sm font-bold text-slate-900 dark:text-white">
						Anomalies Référentiel par Gravité
					</h3>
					<p class="text-xs text-slate-500 dark:text-slate-400">
						Croisement RH, Adhérents & Prestations
					</p>
				</div>
				<span class="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold dark:bg-slate-800">
					{dq.resume.totalAnomalies}
				</span>
			</div>
			<ChartCanvas
				type="doughnut"
				data={qualitySeverityChartData}
				options={{ cutout: '64%' }}
				heightClass="h-60"
				ariaLabel="Graphique en anneau des anomalies qualité par gravité"
			/>
		</div>

		<!-- Graphique 2 : Écarts IAM par typologie -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="mb-3 flex items-center justify-between">
				<div>
					<h3 class="text-sm font-bold text-slate-900 dark:text-white">
						Audit des Habilitations (IAM)
					</h3>
					<p class="text-xs text-slate-500 dark:text-slate-400">
						Volume d'écarts par famille de risque
					</p>
				</div>
				<a
					href="/habilitations"
					class="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
				>
					Simuler revue
				</a>
			</div>
			<ChartCanvas
				type="bar"
				data={iamCategoryChartData}
				options={{
					plugins: { legend: { display: false } }
				}}
				heightClass="h-60"
				ariaLabel="Graphique en barres des anomalies d'habilitations"
			/>
		</div>

		<!-- Graphique 3 : Exposition DORA par prestataire TIC -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="mb-3 flex items-center justify-between">
				<div>
					<h3 class="text-sm font-bold text-slate-900 dark:text-white">
						Exposition Prestataires TIC (DORA)
					</h3>
					<p class="text-xs text-slate-500 dark:text-slate-400">
						Durée cumulée d'indisponibilité en minutes
					</p>
				</div>
				<a
					href="/dora"
					class="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
				>
					Seuils DORA
				</a>
			</div>
			<ChartCanvas
				type="bar"
				data={doraProviderChartData}
				options={{
					indexAxis: 'y',
					plugins: { legend: { display: false } }
				}}
				heightClass="h-60"
				ariaLabel="Graphique horizontal de l'indisponibilité par prestataire TIC"
			/>
		</div>
	</section>

	<!-- Synthèse opérationnelle : alertes prioritaires -->
	<section class="grid grid-cols-1 gap-4 lg:grid-cols-2">
		<!-- Top urgences Qualité -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="flex items-center justify-between">
				<h3 class="text-sm font-bold text-slate-900 dark:text-white">
					Écarts Critiques Référentiel & Prestations
				</h3>
				<a
					href="/qualite"
					class="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
				>
					Voir tout ({dq.resume.totalAnomalies}) →
				</a>
			</div>
			<div class="mt-3 space-y-2.5">
				{#each topCriticalQuality as item (item.id)}
					<div
						class="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
					>
						<div class="flex items-center justify-between gap-2">
							<span class="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
								{item.codeRegle} • {item.identifiantCible}
							</span>
							<span
								class="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300"
							>
								{item.source}
							</span>
						</div>
						<p class="mt-1 text-xs text-slate-700 dark:text-slate-300">
							{cockpit.displayText(item.detail)}
						</p>
					</div>
				{/each}
			</div>
		</div>

		<!-- Top Incidents Majeurs DORA -->
		<div
			class="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="flex items-center justify-between">
				<h3 class="text-sm font-bold text-slate-900 dark:text-white">
					Incidents Majeurs DORA & Statut ACPR
				</h3>
				<a
					href="/dora"
					class="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
				>
					Registre complet ({dora.kpis.totalIncidents}) →
				</a>
			</div>
			<div class="mt-3 space-y-2.5">
				{#each topMajorIncidents as inc (inc.id_incident)}
					<div
						class="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<span class="font-mono text-xs font-bold text-slate-900 dark:text-white">
								{inc.id_incident} • {inc.service_impacte}
							</span>
							<span
								class="rounded-md px-2 py-0.5 text-[10px] font-semibold {inc.delaisNotification
									?.alerteNotificationRequise
									? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
									: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}"
							>
								{inc.statut}
							</span>
						</div>
						<p class="mt-1 text-xs text-slate-600 dark:text-slate-300">
							Prestataire : <strong>{inc.prestataire_tic}</strong> • Durée :
							<strong>{inc.duree_minutes} min</strong> • Impact :
							<strong>{inc.adherents_impactes} adhérents</strong> • Perte données :
							<strong>{inc.perte_donnees}</strong>
						</p>
					</div>
				{:else}
					<p class="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-950/50">
						Aucun incident qualifié Majeur avec les seuils DORA actuels.
					</p>
				{/each}
			</div>
		</div>
	</section>
</div>
