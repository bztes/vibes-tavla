<!-- The full-screen view of one connection. -->
<script lang="ts">
	import { CloudOff } from '@lucide/svelte';
	import type { ConnectionInfo } from './types';
	import { partsOf } from './registry';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { setShown } from '#lib/shown.svelte.js';

	let { connection, shown = true }: { connection: ConnectionInfo; shown?: boolean } = $props();

	setShown(() => shown);

	const View = $derived(partsOf(connection.integration)?.View);
</script>

<div class="absolute inset-0 overflow-hidden">
	{#if View}
		<View {connection} />
	{:else}
		<div class="grid size-full place-items-center">
			<EmptyState
				icon={CloudOff}
				title="Unknown integration"
				description={connection.integration}
			/>
		</div>
	{/if}
</div>
