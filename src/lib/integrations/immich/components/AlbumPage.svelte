<!-- An album, or all photos: its photos, and pinning it to the picture frame. -->
<script lang="ts">
	import { Pin, PinOff, Users } from '@lucide/svelte';
	import { getAlbumPhotos, getPhotoAlbum, pinAlbum, unpinAlbum } from '../immich.remote';
	import Button from '#lib/components/ui/Button.svelte';
	import { notifier } from '#lib/notifications.svelte.js';
	import { liveFrame } from '../frame.svelte';
	import type { ConnectionInfo } from '../../types';
	import { ALL_PHOTOS, count, formatRange } from '../types';
	import PhotoGrid from './PhotoGrid.svelte';

	let { connection, id }: { connection: ConnectionInfo; id: string } = $props();

	const notify = $derived(notifier(connection));
	const album = $derived(await getPhotoAlbum({ connection: connection.id, album: id }));
	const pins = liveFrame(() => connection.id);
	const pinned = $derived(pins.current?.pins.some((p) => p.album === id) ?? false);
	const is = $derived(id === ALL_PHOTOS ? 'are' : 'is');
	let busy = $state(false);

	const load = $derived((page: number) =>
		getAlbumPhotos({ connection: connection.id, album: id, page })
	);

	async function togglePin() {
		busy = true;
		try {
			const input = { connection: connection.id, album: id };
			if (pinned) {
				await unpinAlbum(input);
				notify.success(`${album.name} ${is} off the picture frame`, undefined, {
					key: `pin:${id}`
				});
			} else {
				await pinAlbum(input);
				notify.success(
					`${album.name} ${is} on the picture frame`,
					'New ones will show up as notifications.',
					{ key: `pin:${id}` }
				);
			}
		} catch (e) {
			notify.error(pinned ? 'Could not unpin' : 'Could not pin', e, { key: `pin:${id}` });
		} finally {
			busy = false;
		}
	}
</script>

<section class="flex flex-wrap items-end gap-4">
	<div class="grid min-w-0 flex-1 basis-64 gap-1">
		<h2 class="text-3xl font-bold tracking-tight">{album.name}</h2>
		<p class="flex flex-wrap items-center gap-x-2 text-muted">
			{#if album.assetCount !== undefined}
				<span>{count(album.assetCount, 'item', 'items')}</span>
			{/if}
			{#if album.startDate}<span>· {formatRange(album.startDate, album.endDate)}</span>{/if}
			{#if album.shared}
				<span class="flex items-center gap-1">· <Users class="size-4" />Shared</span>
			{/if}
		</p>
		{#if album.description}<p class="mt-1 max-w-prose text-sm">{album.description}</p>{/if}
	</div>
	<div class="flex flex-wrap gap-2">
		<Button size="lg" loading={busy} aria-pressed={pinned} onclick={togglePin}>
			{#if pinned}<PinOff />Unpin{:else}<Pin />Pin to frame{/if}
		</Button>
	</div>
</section>

<PhotoGrid
	connection={connection.id}
	{load}
	album={album.name}
	empty={id === ALL_PHOTOS ? 'No photos yet.' : 'This album is empty.'}
/>
