<!-- One device: its state at a glance. A tap only opens its dialog, it never switches anything. -->
<script lang="ts">
	import { tile as tileStyle } from '#lib/components/ui/tile.js';
	import {
		controls,
		hasControls,
		readingsOf,
		summary,
		tileActive,
		tileAlert,
		tileReadings,
		type Reading,
		type Tile
	} from '../types';
	import { kindIcon } from '../kinds';

	interface Props {
		tile: Tile;
		onopen: () => void;
	}

	let { tile, onopen }: Props = $props();

	const ep = $derived(tile.ep);
	const Icon = $derived(kindIcon(tile.kind, ep));
	const c = $derived(controls(ep));
	const active = $derived(tileActive(tile));
	const alert = $derived(tileAlert(tile));
	const readings = $derived(tileReadings(tile));
	/** readings of the other endpoints, e.g. the power meter next to a plug's switch */
	const extra = $derived(tile.eps.filter((e) => e !== ep).flatMap(readingsOf));
	const offline = $derived(
		tile.node.online ? undefined : tile.node.state === 'connecting' ? 'Connecting…' : 'Offline'
	);
	const fmt = (r: Pick<Reading, 'value' | 'unit'>) => `${r.value}${r.unit ? ` ${r.unit}` : ''}`;
	/** a big number: the room temperature of a thermostat, the first value of a sensor */
	const headline = $derived.by(() => {
		if (offline) return undefined;
		if (c.thermostat && ep.localTemperature != null)
			return { value: ep.localTemperature.toFixed(1), unit: '°C' };
		if (!hasControls(ep) && readings[0] && /^-?[\d.]+$/.test(readings[0].value)) return readings[0];
		return undefined;
	});
	const line = $derived.by(() => {
		if (offline) return offline;
		const rest = extra.map(fmt);
		if (c.thermostat) {
			if (ep.systemMode === 0 || ep.on === false) return ['Off', ...rest].join(' · ');
			if (ep.systemMode === 3 && ep.coolingSetpoint != null)
				return [`Cooling to ${ep.coolingSetpoint}°`, ...rest].join(' · ');
			if (ep.heatingSetpoint != null)
				return [`Heating to ${ep.heatingSetpoint}°`, ...rest].join(' · ');
		}
		if (headline) return readings.slice(1).map(fmt).join(' · ');
		const own = summary(ep) ?? readingsOf(ep).map(fmt).join(' · ');
		return [own, ...rest].filter(Boolean).join(' · ');
	});
</script>

<button
	class={tileStyle({
		tone: active ? 'active' : alert ? 'alert' : 'surface',
		class: ['min-h-36 cursor-pointer justify-between gap-3', !tile.node.online && 'opacity-55']
	})}
	aria-haspopup="dialog"
	aria-label="{tile.name}: {line}"
	onclick={onopen}
>
	<span
		class={[
			'grid size-11 place-items-center rounded-xl [&_svg]:size-5',
			active
				? 'bg-primary text-primary-foreground'
				: alert
					? 'bg-danger text-white'
					: 'bg-raised text-muted'
		]}
	>
		<Icon />
	</span>

	<span class="block min-w-0">
		<span class="line-clamp-2 block leading-tight font-semibold">{tile.name}</span>
		{#if headline}
			<span class="mt-1 block text-2xl font-semibold tabular-nums">
				{headline.value}<span class="text-base font-normal text-muted"> {headline.unit}</span>
			</span>
		{/if}
		{#if line}
			<span
				class={['mt-0.5 block truncate text-sm', alert ? 'font-medium text-danger' : 'text-muted']}
			>
				{line}
			</span>
		{/if}
	</span>
</button>
