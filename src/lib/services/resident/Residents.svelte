<!-- What the integrations need on every screen; lives in the dashboard layout. -->
<script lang="ts">
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import { residentService } from './index';

	let { connections }: { connections: ConnectionInfo[] } = $props();
</script>

{#each residentService.all as [integration, Resident] (integration)}
	<Resident connections={connections.filter((i) => i.integration === integration)} />
{/each}
