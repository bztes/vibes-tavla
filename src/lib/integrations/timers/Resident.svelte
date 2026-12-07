<!--
	What timers need on every screen: keeping them fresh, and ringing. Lives in the layout.
-->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import Ringer from './components/Ringer.svelte';

	/** the timers connections */
	let { connections }: { connections: ConnectionInfo[] } = $props();
</script>

{#each connections as connection (connection.id)}
	<Ringer {connection} />
{/each}
