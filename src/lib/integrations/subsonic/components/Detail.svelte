<!-- An album or playlist with its songs. -->
<script lang="ts">
	import { Play, Shuffle } from '@lucide/svelte';
	import { getAlbum, getPlaylist } from '../subsonic.remote';
	import Button from '#lib/components/ui/Button.svelte';
	import { player } from '../player.svelte';
	import Cover from './Cover.svelte';
	import SongList from './SongList.svelte';
	import type { AlbumDetail, PlaylistDetail } from '../types';

	interface Props {
		connection: string;
		kind: 'album' | 'playlist';
		id: string;
		onartist: (id: string) => void;
	}

	let { connection, kind, id, onartist }: Props = $props();

	const item: AlbumDetail | PlaylistDetail = $derived(
		kind === 'album'
			? await getAlbum({ connection, album: id })
			: await getPlaylist({ connection, playlist: id })
	);
	const album = $derived('artist' in item ? item : null);

	function shuffled() {
		const songs = [...item.songs];
		for (let i = songs.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[songs[i], songs[j]] = [songs[j], songs[i]];
		}
		return songs;
	}
</script>

<section class="flex flex-wrap items-end gap-6">
	<Cover
		{connection}
		cover={item.coverArt}
		size={600}
		class="w-44 rounded-3xl shadow-xl shadow-black/15 md:w-56"
	/>
	<div class="grid min-w-0 flex-1 gap-3">
		<div>
			<h2 class="text-3xl font-bold tracking-tight">{item.name}</h2>
			<p class="text-muted">
				{#if album}
					{#if album.artistId}
						<button
							class="font-medium text-fg hover:underline"
							onclick={() => onartist(album.artistId!)}
						>
							{album.artist}
						</button>
					{:else}
						{album.artist}
					{/if}
					{#if album.year}· {album.year}{/if}
				{:else}
					Playlist · {item.songs.length} songs
				{/if}
			</p>
		</div>
		<div class="flex gap-2">
			<Button
				variant="primary"
				size="lg"
				disabled={!item.songs.length}
				onclick={() => player.play(connection, item.songs)}
			>
				<Play />Play
			</Button>
			<Button
				size="lg"
				disabled={!item.songs.length}
				onclick={() => player.play(connection, shuffled())}
			>
				<Shuffle />Shuffle
			</Button>
		</div>
	</div>
</section>

<SongList {connection} songs={item.songs} withAlbum={kind === 'playlist'} />
