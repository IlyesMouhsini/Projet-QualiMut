<script lang="ts" generics="T extends ChartType = ChartType">
	import Chart, {
		type ChartConfiguration,
		type ChartData,
		type ChartOptions,
		type ChartType
	} from 'chart.js/auto';
	import { cockpit } from '$lib/stores/cockpit.svelte';

	interface Props {
		type: T;
		data: ChartData<T>;
		options?: ChartOptions<T>;
		heightClass?: string;
		ariaLabel: string;
	}

	let {
		type,
		data,
		options = {} as ChartOptions<T>,
		heightClass = 'h-64',
		ariaLabel
	}: Props = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);

	$effect(() => {
		const canvas = canvasEl;
		if (!canvas) return;

		const isDark = cockpit.theme === 'dark';
		const textColor = isDark ? '#cbd5e1' : '#334155';
		const mutedGridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
		const tooltipBg = isDark ? '#0f172a' : '#ffffff';
		const tooltipBorder = isDark ? '#334155' : '#cbd5e1';
		const tooltipText = isDark ? '#f8fafc' : '#0f172a';

		const baseScales =
			type === 'doughnut' || type === 'pie' || type === 'polarArea'
				? undefined
				: {
						x: {
							ticks: { color: textColor, font: { size: 11 } },
							grid: { color: mutedGridColor }
						},
						y: {
							ticks: { color: textColor, font: { size: 11 } },
							grid: { color: mutedGridColor }
						}
					};

		const rawOpts = options as ChartOptions;
		const mergedOptions: ChartOptions = {
			responsive: true,
			maintainAspectRatio: false,
			animation: { duration: 220 },
			...rawOpts,
			plugins: {
				legend: {
					labels: {
						color: textColor,
						boxWidth: 12,
						padding: 14,
						font: { size: 12 }
					},
					...(rawOpts.plugins?.legend ?? {})
				},
				tooltip: {
					backgroundColor: tooltipBg,
					titleColor: tooltipText,
					bodyColor: tooltipText,
					borderColor: tooltipBorder,
					borderWidth: 1,
					padding: 10,
					...(rawOpts.plugins?.tooltip ?? {})
				}
			},
			...(baseScales
				? {
						scales: {
							...baseScales,
							...(rawOpts.scales ?? {})
						}
					}
				: {})
		};

		const config: ChartConfiguration = {
			type,
			data: structuredClone($state.snapshot(data)) as ChartData,
			options: mergedOptions
		};

		const instance = new Chart(canvas, config);

		return () => {
			instance.destroy();
		};
	});
</script>

<div class="relative w-full {heightClass}">
	<canvas bind:this={canvasEl} aria-label={ariaLabel}></canvas>
</div>
