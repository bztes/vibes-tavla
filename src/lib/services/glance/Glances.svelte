<!-- The glances of the connections, on the ambient screen; one that fails is left out. -->
<script lang="ts">
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import { glanceService } from './index';

	let { connections }: { connections: ConnectionInfo[] } = $props();

	const glances = $derived(
		connections.flatMap((connection) => {
			const Glance = glanceService.of(connection.integration);
			return Glance ? [{ connection, Glance }] : [];
		})
	);
</script>

{#each glances as { connection, Glance } (connection.id)}
	<svelte:boundary><Glance {connection} />{#snippet failed()}{/snippet}</svelte:boundary>
{/each}
