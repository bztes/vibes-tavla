<!-- An artist with all their albums. -->
<script lang="ts">
	import { getArtist } from '../subsonic.remote';
	import AlbumGrid from './AlbumGrid.svelte';
	import Cover from './Cover.svelte';

	interface Props {
		connection: string;
		id: string;
		onopen: (album: string) => void;
	}

	let { connection, id, onopen }: Props = $props();

	const artist = $derived(await getArtist({ connection, artist: id }));
	// newest first, albums without a year last
	const albums = $derived(artist.albums.toSorted((a, b) => (b.year ?? 0) - (a.year ?? 0)));
</script>

<section class="flex flex-wrap items-center gap-6">
	<Cover
		{connection}
		cover={artist.coverArt}
		size={600}
		class="w-36 rounded-full shadow-xl shadow-black/15 md:w-44"
	/>
	<div class="min-w-0 flex-1">
		<h2 class="text-3xl font-bold tracking-tight">{artist.name}</h2>
		<p class="text-muted">
			{albums.length}
			{albums.length === 1 ? 'album' : 'albums'}
		</p>
	</div>
</section>

<AlbumGrid {connection} {albums} showYear {onopen} />
