<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import { getTimersSettings, saveTimersSettings } from './timers.remote';
	import { DEFAULT_CONFIG } from './types';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';

	let { id, onsaved, onback }: SettingsProps = $props();

	const minutes = (values: number[]) => values.map((value) => ({ value, label: `${value} min` }));
	const SNOOZE = minutes([5, 9, 10, 15]);
	const RING = minutes([1, 5, 10, 30]);

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getTimersSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Timers',
		icon: stored?.icon ?? 'timer',
		snoozeMinutes: stored?.snoozeMinutes ?? DEFAULT_CONFIG.snoozeMinutes,
		ringMinutes: stored?.ringMinutes ?? DEFAULT_CONFIG.ringMinutes
	});

	async function save() {
		await saveTimersSettings({ id, ...s });
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} {save} isNew={!id} {onback}>
	<p class="text-sm text-muted">
		Timers and alarms are shared: one set on any tablet rings on all of them, and stopping it on one
		stops it everywhere.
	</p>
	<Segmented
		label="Snooze for"
		options={SNOOZE}
		value={s.snoozeMinutes}
		onchange={(v: number) => (s.snoozeMinutes = v)}
	/>
	<Segmented
		label="Stop ringing after"
		options={RING}
		value={s.ringMinutes}
		onchange={(v: number) => (s.ringMinutes = v)}
	/>
	<p class="-mt-2 text-xs text-muted">
		When nobody stops a timer or alarm, it goes quiet by itself after this long.
	</p>
</SettingsForm>
