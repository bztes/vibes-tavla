<!-- Loading and error states shared by the integration views. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { CloudOff, RotateCw } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { name, children }: { name: string; children: Snippet } = $props();
</script>

<svelte:boundary>
	{@render children()}

	{#snippet pending()}
		<div class="grid size-full place-items-center text-sm text-muted">Loading {name}…</div>
	{/snippet}

	{#snippet failed(error, reset)}
		<div class="grid size-full place-items-center">
			<EmptyState icon={CloudOff} title="Could not load {name}" description={errorMessage(error)}>
				<Button onclick={reset}><RotateCw />Try again</Button>
			</EmptyState>
		</div>
	{/snippet}
</svelte:boundary>
