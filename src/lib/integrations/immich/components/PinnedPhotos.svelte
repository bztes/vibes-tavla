<!--
	The photos pinned on their own, the last pinned first. One unpinned here stays until the page is
	opened again, so it can be pinned back.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { liveFrame } from '../frame.svelte';
	import type { ConnectionInfo } from '../../types';
	import PhotoGrid from './PhotoGrid.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const frame = liveFrame(() => connection.id);
	const items = untrack(() => frame.current?.single ?? []);
	const load = () => Promise.resolve({ items, next: null });
</script>

<h2 class="text-3xl font-bold tracking-tight">Pinned photos</h2>

<PhotoGrid connection={connection.id} {load} empty="No photo pinned." />
