<!-- The receivers of a connection, each with what plays on it and its controls. -->
<script lang="ts">
	import { Cast } from '@lucide/svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import AppTitle from '#lib/components/dash/AppTitle.svelte';
	import type { ConnectionInfo } from '../types';
	import { listReceivers } from './dlna.remote';
	import ReceiverCard from './components/ReceiverCard.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const receivers = $derived(await listReceivers(connection.id));
</script>

{#if !receivers.length}
	<div class="grid size-full place-items-center">
		<EmptyState
			icon={Cast}
			title="No receivers yet"
			description="Add receivers in the settings of {connection.name}."
		/>
	</div>
{:else}
	<div class="size-full scrollbar-thin overflow-y-auto">
		<div class="mx-auto grid max-w-xl gap-4 px-4 pt-6 pb-10 md:px-10 md:pt-16">
			<AppTitle class="mb-2">
				<h1 class="truncate text-3xl font-bold tracking-tight">{connection.name}</h1>
			</AppTitle>
			{#each receivers as receiver (receiver.id)}
				<ReceiverCard {connection} {receiver} />
			{/each}
			<p class="mt-2 text-center text-sm text-muted">
				Play music or photos on a receiver with the <span class="font-medium">Play on</span> button in
				their views.
			</p>
		</div>
	</div>
{/if}
