<!--
	What calendars need on every screen: their reminders. Lives in the layout.
-->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import Reminders from './components/Reminders.svelte';

	/** the calendar connections */
	let { connections }: { connections: ConnectionInfo[] } = $props();
</script>

{#each connections as connection (connection.id)}
	<Reminders {connection} />
{/each}
