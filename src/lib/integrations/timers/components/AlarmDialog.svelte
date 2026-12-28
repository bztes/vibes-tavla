<!-- Adds an alarm (no `alarm`) or changes one: time, name and the days it repeats on. -->
<script lang="ts">
	import { Trash2 } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { daysLabel, weekdays, type Alarm } from '../types';
	import type { timerActions } from '../actions';

	interface Props {
		open: boolean;
		/** the alarm to change; none: a new one */
		alarm?: Alarm;
		firstDay: number;
		act: ReturnType<typeof timerActions>;
	}

	let { open = $bindable(), alarm, firstDay, act }: Props = $props();

	const formId = $props.id();

	/** a new alarm starts at the next full hour */
	const nextHour = () => `${String((new Date().getHours() + 1) % 24).padStart(2, '0')}:00`;

	let time = $state('');
	let label = $state('');
	let days = $state<number[]>([]);
	let saving = $state(false);

	// filled anew each time it opens
	$effect.pre(() => {
		if (!open) return;
		time = alarm?.time ?? nextHour();
		label = alarm?.label ?? '';
		days = [...(alarm?.days ?? [])];
	});

	const toggle = (day: number) =>
		(days = days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		const ok = await act.saveAlarm({ alarm: alarm?.id, time, label, days, enabled: true });
		saving = false;
		if (ok) open = false;
	}

	async function remove() {
		if (alarm && (await act.alarm(alarm.id, 'delete'))) open = false;
	}
</script>

<Dialog bind:open title={alarm ? 'Edit alarm' : 'New alarm'} size="sm">
	<form id={formId} class="grid gap-5" onsubmit={save}>
		<input
			type="time"
			required
			aria-label="Time"
			class="w-full rounded-2xl bg-raised py-3 text-center text-5xl font-semibold tracking-tight tabular-nums focus:ring-3 focus:ring-ring/20 focus:outline-none"
			bind:value={time}
		/>
		<Field label="Name (optional)" for="{formId}-label">
			<Input id="{formId}-label" maxlength={40} placeholder="Wake up" bind:value={label} />
		</Field>
		<div class="grid gap-2">
			<span class="text-sm font-medium">Repeat · {daysLabel(days, firstDay)}</span>
			<div class="grid grid-cols-7 gap-1.5">
				{#each weekdays(firstDay) as d (d.day)}
					{const on = $derived(days.includes(d.day))}
					<button
						type="button"
						aria-pressed={on}
						class={[
							'h-11 rounded-full text-sm font-medium transition-colors',
							on ? 'bg-primary text-primary-foreground' : 'bg-raised text-muted hover:text-fg'
						]}
						onclick={() => toggle(d.day)}
					>
						{d.label.slice(0, 2)}
					</button>
				{/each}
			</div>
		</div>
	</form>

	{#snippet footer()}
		{#if alarm}
			<Button variant="danger-ghost" class="mr-auto" onclick={remove}><Trash2 />Delete</Button>
		{/if}
		<Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
		<Button type="submit" form={formId} variant="primary" loading={saving} disabled={saving}>
			Save
		</Button>
	{/snippet}
</Dialog>
