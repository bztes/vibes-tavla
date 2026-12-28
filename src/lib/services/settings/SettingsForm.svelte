<!--
	The frame of an integration's settings form: name, the integration's fields (children), icon, and the
	Save button. What is loaded, checked, tested and saved is the integration's: it passes `save`, and
	its own buttons (a connection test) as `actions`, which can report in `status`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Status } from './types';
	import { ChevronLeft, CircleCheck } from '@lucide/svelte';
	import { ICONS, ICON_KEYS } from '#lib/icons.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	interface Props {
		/** shown in the dock */
		name: string;
		/** a key of `ICONS` */
		icon: string;
		save: () => Promise<void>;
		/** the integration's own buttons, before Save */
		actions?: Snippet;
		/** shown above the buttons; cleared when saving starts */
		status?: Status | null;
		/** a new connection: the button says Connect */
		isNew: boolean;
		/** back to the choice of integration */
		onback?: () => void;
		/** the integration's own fields */
		children: Snippet;
	}

	let {
		name = $bindable(),
		icon = $bindable(),
		save,
		actions,
		status = $bindable(null),
		isNew,
		onback,
		children
	}: Props = $props();

	const formId = $props.id();
	let saving = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		status = null;
		try {
			await save();
		} catch (err) {
			status = { ok: false, text: errorMessage(err) };
		} finally {
			saving = false;
		}
	}
</script>

<form id={formId} class="grid gap-4" onsubmit={submit}>
	<Field label="Name" for="{formId}-name" hint="Shown in the dock.">
		<Input id="{formId}-name" bind:value={name} maxlength={40} required />
	</Field>

	{@render children()}

	<fieldset class="grid gap-1.5">
		<legend class="mb-1.5 text-sm font-medium">Icon</legend>
		<div class="grid grid-cols-8 gap-1.5 max-sm:grid-cols-6">
			{#each ICON_KEYS as key (key)}
				{const Icon = $derived(ICONS[key].icon)}
				<label class="cursor-pointer" title={ICONS[key].label}>
					<input class="peer sr-only" type="radio" value={key} bind:group={icon} />
					<span
						class="grid aspect-square place-items-center rounded-xl border border-transparent text-muted transition-colors peer-checked:border-primary peer-checked:bg-primary/15 peer-checked:text-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring/50 hover:bg-raised hover:text-fg"
					>
						<Icon class="size-5" />
						<span class="sr-only">{ICONS[key].label}</span>
					</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<div
		class="sticky -bottom-5 -mx-6 -mb-5 flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-6 py-3"
	>
		{#if status}
			<p
				class={[
					'flex w-full items-start gap-2 rounded-xl px-3 py-2 text-sm',
					status.ok ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
				]}
				role="status"
			>
				{#if status.ok}<CircleCheck class="mt-0.5 size-4 shrink-0" />{/if}
				{status.text}
			</p>
		{/if}
		{#if onback}
			<Button variant="ghost" class="mr-auto" onclick={onback}><ChevronLeft />Back</Button>
		{/if}
		{@render actions?.()}
		<Button variant="primary" type="submit" loading={saving} disabled={saving}>
			{isNew ? 'Connect' : 'Save'}
		</Button>
	</div>
</form>
