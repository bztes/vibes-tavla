<!-- The controls of one endpoint: power, brightness, color, climate, fan, blinds, lock. -->
<script lang="ts">
	import {
		ArrowDownToLine,
		ArrowUpToLine,
		Lock,
		LockOpen,
		Minus,
		Plus,
		Square
	} from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import Slider from '#lib/components/ui/Slider.svelte';
	import Switch from '#lib/components/ui/Switch.svelte';
	import {
		FAN_MODES,
		SYSTEM_MODES,
		controls,
		percentOfLevel,
		systemModes,
		type Endpoint,
		type HubAction
	} from '../types';

	interface Props {
		ep: Endpoint;
		writable: boolean;
		onact: (a: HubAction) => void;
	}

	let { ep, writable, onact }: Props = $props();

	const c = $derived(controls(ep));

	const kelvin = (mireds: number) => Math.round(1e6 / mireds / 100) * 100;

	const heating = $derived(ep.systemMode !== 3);
	const setpoint = $derived(heating ? ep.heatingSetpoint : ep.coolingSetpoint);

	function stepSetpoint(by: number) {
		if (setpoint == null) return;
		const celsius = Math.round((setpoint + by) * 2) / 2;
		onact({ do: 'setpoint', which: heating ? 'heat' : 'cool', celsius });
	}
</script>

<div class="grid gap-5">
	{#if c.onOff}
		<Switch
			label="Power"
			description={ep.on ? 'On' : 'Off'}
			checked={!!ep.on}
			disabled={!writable}
			onchange={(e: Event & { currentTarget: HTMLInputElement }) =>
				onact({ do: e.currentTarget.checked ? 'on' : 'off' })}
		/>
	{/if}

	{#if c.level}
		<Slider
			label="Brightness"
			min={1}
			value={Math.max(1, percentOfLevel(ep.level))}
			format={(v: number) => `${v} %`}
			disabled={!writable}
			onchange={(percent: number) => onact({ do: 'level', percent })}
		/>
	{/if}

	{#if c.colorTemperature}
		{const min = $derived(ep.colorTempMin ?? 153)}
		{const max = $derived(ep.colorTempMax ?? 500)}
		<Slider
			label="Color"
			{min}
			{max}
			value={ep.colorTemperature ?? Math.round((min + max) / 2)}
			format={(m: number) => `${kelvin(m)} K`}
			track="linear-gradient(90deg, #cfe3ff, #fff4e0 45%, #ffb35c)"
			disabled={!writable}
			onchange={(mireds: number) => onact({ do: 'colorTemperature', mireds })}
		/>
	{/if}

	{#if c.thermostat}
		<div class="grid gap-2">
			<span class="text-sm font-medium">{heating ? 'Heat to' : 'Cool to'}</span>
			<div class="flex items-center justify-between gap-3 rounded-2xl bg-raised p-2">
				<Button
					size="icon-lg"
					variant="ghost"
					aria-label="Colder"
					disabled={!writable || setpoint == null}
					onclick={() => stepSetpoint(-0.5)}
				>
					<Minus />
				</Button>
				<span class="text-4xl font-semibold tabular-nums">
					{setpoint == null ? '–' : setpoint.toFixed(1)}<span class="text-xl text-muted"> ° </span>
				</span>
				<Button
					size="icon-lg"
					variant="ghost"
					aria-label="Warmer"
					disabled={!writable || setpoint == null}
					onclick={() => stepSetpoint(0.5)}
				>
					<Plus />
				</Button>
			</div>
			{#if ep.localTemperature != null}
				<p class="text-sm text-muted">
					Now {ep.localTemperature.toFixed(1)} °C{#if ep.outdoorTemperature != null}, outside
						{ep.outdoorTemperature.toFixed(1)} °C{/if}
				</p>
			{/if}
		</div>
		<Segmented
			label="Mode"
			options={systemModes(ep).map((m) => ({ value: m, label: SYSTEM_MODES[m] ?? `${m}` }))}
			value={ep.systemMode}
			disabled={!writable}
			onchange={(mode: number) => onact({ do: 'systemMode', mode })}
		/>
	{/if}

	{#if c.fan}
		<Segmented
			label="Fan"
			options={FAN_MODES}
			value={ep.fanMode}
			disabled={!writable}
			onchange={(mode: number) => onact({ do: 'fanMode', mode })}
		/>
	{/if}

	{#if c.blinds}
		<div class="grid grid-cols-3 gap-2">
			<Button size="lg" disabled={!writable} onclick={() => onact({ do: 'open' })}>
				<ArrowUpToLine />Open
			</Button>
			<Button size="lg" disabled={!writable} onclick={() => onact({ do: 'stop' })}>
				<Square />Stop
			</Button>
			<Button size="lg" disabled={!writable} onclick={() => onact({ do: 'close' })}>
				<ArrowDownToLine />Close
			</Button>
		</div>
		{#if ep.closedPercent != null}
			<Slider
				label="Open"
				value={Math.round(100 - ep.closedPercent)}
				format={(v: number) => `${v} %`}
				disabled={!writable}
				onchange={(openPercent: number) => onact({ do: 'position', openPercent })}
			/>
		{/if}
	{/if}

	{#if c.lock}
		<div class="grid grid-cols-2 gap-2">
			<Button
				size="lg"
				variant={ep.lockState === 1 ? 'primary' : 'secondary'}
				disabled={!writable}
				onclick={() => onact({ do: 'lock' })}
			>
				<Lock />Lock
			</Button>
			<Button
				size="lg"
				variant={ep.lockState === 2 || ep.lockState === 3 ? 'primary' : 'secondary'}
				disabled={!writable}
				onclick={() => onact({ do: 'unlock' })}
			>
				<LockOpen />Unlock
			</Button>
		</div>
	{/if}
</div>
