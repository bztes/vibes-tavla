<!--
	What Immich needs on every screen: the news watchers and the photo viewer.
	Lives in the layout.
-->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import { viewer } from './viewer.svelte';
	import PhotoViewer from './components/PhotoViewer.svelte';
	import FullscreenBoundary from './components/FullscreenBoundary.svelte';
	import Watcher from './components/Watcher.svelte';

	/** the Immich connections */
	let { connections: immich }: { connections: ConnectionInfo[] } = $props();

	// the connection was removed while its viewer was open
	$effect(() => {
		if (viewer.current && !immich.some((i) => i.id === viewer.current?.connection.id))
			viewer.close();
	});
</script>

{#each immich as i (i.id)}
	<Watcher connection={i} />
{/each}

{#if viewer.current}
	{#key viewer.current}
		<FullscreenBoundary onclose={() => viewer.close()}>
			<PhotoViewer request={viewer.current} />
		</FullscreenBoundary>
	{/key}
{/if}
