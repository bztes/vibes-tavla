<!-- A full-screen view that loads: black while it does, a retry screen if it fails. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { RotateCw, X } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { onclose, children }: { onclose: () => void; children: Snippet } = $props();
</script>

<svelte:boundary>
	{@render children()}

	{#snippet pending()}
		<div class="fixed inset-0 z-[45] bg-black"></div>
	{/snippet}

	{#snippet failed(error, reset)}
		<div class="fixed inset-0 z-[45] grid place-items-center bg-bg">
			<EmptyState title="Could not load the photos" description={errorMessage(error)}>
				<div class="flex gap-2">
					<Button onclick={reset}><RotateCw />Try again</Button>
					<Button variant="ghost" onclick={onclose}><X />Close</Button>
				</div>
			</EmptyState>
		</div>
	{/snippet}
</svelte:boundary>
