<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import { getWeatherSettings, saveWeatherSettings, checkWeatherSettings } from './weather.remote';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';
	import type { Status } from '#lib/services/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { id, onsaved, onback }: SettingsProps = $props();

	const UNITS = [
		{ value: 'metric', label: 'Metric (°C, km/h, mm)' },
		{ value: 'imperial', label: 'Imperial (°F, mph, in)' }
	] as const;
	type Unit = (typeof UNITS)[number]['value'];

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getWeatherSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Weather',
		icon: stored?.icon ?? 'weather',
		location: stored?.location ?? '',
		units: stored?.units || 'metric'
	});

	// the select only offers units the server knows
	const settings = () => ({ id, ...s, units: s.units as Unit });

	let status = $state<Status | null>(null);
	let checking = $state(false);

	/** Tries the settings without saving them. */
	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkWeatherSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveWeatherSettings(settings());
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} bind:status {save} isNew={!id} {onback}>
	<Field
		label="Place"
		for="int-location"
		hint="A city or town, with a country code if the name is ambiguous (Springfield, US), or coordinates (52.52, 13.40). Test the connection to see which place was found."
	>
		<Input
			id="int-location"
			autocomplete="off"
			placeholder="Berlin"
			required
			bind:value={s.location}
		/>
	</Field>
	<Field label="Units" for="int-units">
		<Select id="int-units" options={UNITS} bind:value={s.units} />
	</Field>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
