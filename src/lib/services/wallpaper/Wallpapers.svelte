<!--
	The slideshow of the ambient screen: the photos the connections offer (the pinned albums of
	Immich), one connection after another. Asked for when it mounts, and again now and then.
-->
<script module lang="ts">
	/** the photos of the last time, shown again at once while they load anew */
	let last: string[] = [];
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import Slideshow from '#lib/components/dash/Slideshow.svelte';
	import { wallpaperService } from './index';

	/** position it with `class`, like a <Slideshow> */
	let { connections, class: klass }: { connections: ConnectionInfo[]; class?: string } = $props();

	/** the photo list is asked for again this often */
	const RELOAD_MS = 5 * 60_000;

	let photos = $state(last);

	$effect(() => {
		const list = connections;
		let gone = false;
		const photosOf = async (connection: ConnectionInfo) => {
			try {
				return (await wallpaperService.of(connection.integration)?.(connection)) ?? [];
			} catch {
				return []; // away for a moment: the next load catches up
			}
		};
		const load = async () => {
			const lists = await Promise.all(list.map(photosOf));
			if (!gone) photos = last = lists.flat();
		};
		void untrack(load);
		const id = setInterval(() => void load(), RELOAD_MS);
		return () => {
			gone = true;
			clearInterval(id);
		};
	});
</script>

{#if photos.length}
	<Slideshow {photos} seconds={30} class={klass} />
{/if}
